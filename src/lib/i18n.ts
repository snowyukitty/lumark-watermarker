/* ============================================================
   Lumark — Lightweight i18n
   Four locales: en, ja, zh-TW, zh-CN.
   Returns t(key) tied to the current settings.language.
   ============================================================ */
import { useLumarkStore } from "./store";
import type { LanguageCode } from "./types";

type Dict = Record<string, string>;

const en: Dict = {
  // Sidebar
  "nav.workspace": "Workspace",
  "nav.presets": "Presets",
  "nav.output": "Output",
  "nav.settings": "Settings",
  "nav.localOnly": "Local-only · no cloud, no login",

  // Empty workbench
  "empty.dropToStart": "Drop to start",
  "empty.trust": "Local-only · no upload, no account",
  "empty.title": "Sign your pictures before you share them",
  "empty.body":
    "Type your mark, then drop in your pictures. The original files are never changed, and nothing leaves this device.",
  "empty.browse": "Browse files",
  "empty.preset": "Choose preset",
  "empty.recent": "Recent",
  "empty.clearRecent": "Clear recent files",
  "empty.reopenAll": "Reopen recent {n}",

  // Workspace strip
  "workspace.images": "Images",
  "workspace.addMore": "Add more",
  "workspace.add": "Add images",
  "workspace.clear": "Clear all",
  "workspace.clearConfirm":
    "Remove all loaded images from the workspace? Files on disk are untouched.",
  "workspace.remove": "Remove",

  // Preview
  "preview.selectImage": "Select an image to preview",
  "preview.unavailableTitle": "Preview unavailable",
  "preview.unavailableBody":
    "The local image could not be displayed. Export will still use the original file.",
  "preview.warmingEngine": "Warming up the preview engine…",
  "preview.preparing": "Preparing preview…",

  // Inspector
  "inspector.kicker": "Watermark",
  "inspector.title": "Visible mark",
  "inspector.text": "Text",
  "inspector.textPlaceholder": "Type the visible watermark…",
  "inspector.textHint":
    "Rendered in preview and export. Hidden mark text stays separate.",
  "inspector.style": "Style",
  "inspector.placement": "Placement",
  "inspector.fontSize": "Font size",
  "inspector.color": "Color",
  "inspector.opacity": "Opacity",
  "inspector.rotation": "Rotation",
  "inspector.position": "Position",
  "inspector.margin": "Margin",

  // Image watermark (logo/signature overlay)
  "imageWm.title": "Image overlay",
  "imageWm.enable": "Enable image overlay",
  "imageWm.enableHint": "Composites a logo or signature image onto every export.",
  "imageWm.chooseLogo": "Choose image…",
  "imageWm.removeLogo": "Remove",
  "imageWm.scale": "Scale",
  "imageWm.opacity": "Opacity",
  "imageWm.position": "Position",
  "imageWm.margin": "Margin",
  "imageWm.noLogo": "No image selected",
  "imageWm.logoLoaded": "Logo loaded",

  // Hidden mark (LSB steganography)
  "hidden.title": "Hidden mark",
  "hidden.metaLsb": "LSB · PNG only",
  "hidden.about":
    "Embeds invisible text data in image pixels using LSB steganography. Only survives lossless formats (PNG). Destroyed by JPEG/lossy WebP.",
  "hidden.enable": "Enable hidden mark",
  "hidden.enableHint": "Embeds text in pixel data during export. Output is forced to PNG.",
  "hidden.mode": "Mode",
  "hidden.modeEmbed": "Embed",
  "hidden.modeExtract": "Extract",
  "hidden.text": "Hidden text",
  "hidden.textPlaceholder": "Text to embed invisibly…",
  "hidden.textHint": "Independent from the visible watermark text.",
  "hidden.pngNotice":
    "Hidden mark requires lossless encoding. Output will be saved as PNG regardless of your format setting.",
  "hidden.extractChoose": "Choose image…",
  "hidden.extractButton": "Extract",
  "hidden.extractResult": "Extracted text",
  "hidden.extractEmpty": "No hidden message found in this image.",
  "hidden.extractError": "Extraction failed: {error}",
  "hidden.capacity": "Capacity: ~{bytes} characters",

  // Action bar
  "action.image": "image",
  "action.images": "images",
  "action.clearSelection": "Clear selection",
  "action.export": "Export",
  "action.exporting": "Exporting…",
  "action.exportComing": "Enable hidden mark in the Inspector to embed invisible text",

  // Export flow
  "export.needImages": "Load at least one image to export.",
  "export.needWatermark": "Add text or enable image overlay first.",
  "export.needFolder": "Pick an output folder first.",
  "export.summary": "{ok} of {total} succeeded",
  "export.progress": "{current} of {total}",
  "export.hiddenMarkNote":
    "Hidden mark is enabled — output will be saved as PNG to preserve LSB data.",
  "export.successOne": "Wrote {path}",
  "export.failedOne": "Failed",
  "export.openFolder": "Reveal folder",
  "export.runAgain": "Run again",
  "export.clearResults": "Clear",
  "export.error": "Export error",

  // Presets
  "presets.kicker": "Presets",
  "presets.title": "A vocabulary for watermarks",
  "presets.body":
    "Each preset fills the visible mark and hidden mark together, using your local token values.",
  "presets.howItWorksTitle": "How presets work",
  "presets.how1":
    "A preset pairs a visible mark template with a hidden mark template, plus suggested style defaults.",
  "presets.how2":
    "Apply fills the templates with your token values and copies the style into your workspace.",
  "presets.how3":
    "After Apply, Lumark opens the Workspace so you can review the result on your image.",
  "presets.tokenValues": "Token values",
  "presets.tokenHint": "Stored on this device",
  "presets.tokensExplainer":
    "Fill in the fields you'll use. A preset can be applied once every field in its visible text has a value.",
  "presets.apply": "Apply",
  "presets.applied": "Applied",
  "presets.visible": "Visible",
  "presets.hidden": "Hidden",
  "presets.previewAlt": "Preview",

  // Save as preset
  "presets.saveTitle": "Save as preset",
  "presets.saveHint":
    "Save your current watermark text and style as a custom preset you can reuse later.",
  "presets.saveName": "Preset name",
  "presets.saveNamePlaceholder": "e.g. Portfolio mark",
  "presets.saveAction": "Save",
  "presets.saveSuccess": "Preset saved",

  // Toasts
  "toast.dismiss": "Dismiss",
  "toast.exportOne": "Exported {count} image to {folder}",
  "toast.exportMany": "Exported {count} images to {folder}",
  "toast.exportPartial": "{ok} of {total} images exported — see Output for details",
  "toast.exportFailed": "Export failed: {error}",
  "toast.showInFolder": "Show in folder",
  "toast.loadSkippedOne": "Could not open {name} — {reason}",
  "toast.loadSkippedMany":
    "{count} files could not be opened (e.g. {first}) — check the file list",
  "presets.footer":
    "Presets only fill text — review the result in the workspace before exporting.",
  "presets.cat.verification": "Verification",
  "presets.cat.protection": "Protection",
  "presets.cat.social": "Social",
  "presets.cat.custom": "Custom",
  "presets.cat.verificationDesc":
    "Stamps for identity checks, contracts, banking, and visa workflows. Large, high-opacity, centered.",
  "presets.cat.protectionDesc":
    "Quiet copyright marks for portfolios and creator work.",
  "presets.cat.socialDesc":
    "Lightweight handle marks for social posts.",
  "presets.cat.customDesc": "Presets you saved yourself.",

  // Token field labels
  "token.purpose": "Purpose",
  "token.platform": "Platform",
  "token.name": "Name",
  "token.handle": "Handle / ID",
  "token.date": "Date",

  // Output
  "output.kicker": "Output",
  "output.title": "Where files go",
  "output.body":
    "Configure how Lumark saves watermarked images. Visible export writes real local files; originals are never overwritten.",
  "output.destination": "Destination",
  "output.destinationHint": "A local folder on this device.",
  "output.notSelected": "Not selected",
  "output.choose": "Choose",
  "output.format": "Format",
  "output.formatHint": "WebP stays lossless. JPG uses the quality slider.",
  "output.quality": "Quality",
  "output.pngLossless": "PNG is always lossless.",
  "output.webpLossless": "WebP is lossless-only in v0.1 — quality is fixed.",
  "output.filename": "Filename",
  "output.filenameHint": "Pick a pattern. Lumark never overwrites originals.",
  "output.filenameExample": "Example",
  "output.prefix": "Prefix",
  "output.suffix": "Suffix",
  "output.metadata": "Metadata",
  "output.metadataHint": "EXIF preservation is planned for a later release.",
  "output.exifLabel": "Preserve EXIF",
  "output.exifHint": "Coming soon · disabled in v0.1.",
  "output.readyTitle": "Ready to export",
  "output.readyEmpty":
    "Load images in the workspace to see what will be exported.",
  "output.readyQueued":
    "{count} {imageWord} queued · {format} · {filename}",
  "output.sizeEstimate": "Estimated ~{size} per image",
  "output.formatPng": "PNG",
  "output.formatJpg": "JPG",
  "output.formatWebp": "WebP",
  "output.formatPngNote": "Lossless",
  "output.formatJpgNote": "Quality-based",
  "output.formatWebpNote": "Lossless only",
  "output.formatPdf": "PDF",
  "output.formatPdfNote": "Single page",

  // Settings
  "settings.kicker": "Preferences",
  "settings.title": "Settings",
  "settings.body":
    "Quiet defaults for repeated desktop work. Everything stays on this device.",
  "settings.appearance": "Appearance",
  "settings.appearanceHint": "Match the desktop or pick a fixed Lumark theme.",
  "settings.themeSystem": "System",
  "settings.themeLight": "Light",
  "settings.themeDark": "Dark",
  "settings.language": "Language",
  "settings.languageHint":
    "Lumark UI language. Token field labels update too.",
  "settings.langEn": "English",
  "settings.langJa": "日本語",
  "settings.langZhTw": "繁體中文",
  "settings.langZhCn": "简体中文",
  "settings.defaultFormat": "Default output format",
  "settings.defaultFormatHint":
    "Used by the export page. WebP stays lossless-only.",
  "settings.localFirst": "Local-first",
  "settings.localFirstHint":
    "Lumark never uploads images and does not need an account.",
  "settings.fact1": "No cloud upload",
  "settings.fact2": "No account, no telemetry",
  "settings.fact3":
    "Paths and metadata only — no base64 image data in memory",
  "settings.experimental": "Experimental",
  "settings.experimentalHint":
    "Shown early. Stays off until the implementation is real.",
  "settings.invisibleLabel": "Invisible watermark processing",
  "settings.invisibleHint": "LSB steganography embeds hidden text in PNG pixels.",
  "settings.shortcuts": "Keyboard shortcuts",
  "settings.shortcutsHint":
    "Ignored while typing in a form field. Use the primary modifier for your platform.",
  "settings.shortcutOpen": "Open images",
  "settings.shortcutExport": "Export",
  "settings.shortcutWorkspace": "Go to Workspace",
  "settings.shortcutPresets": "Go to Presets",
  "settings.shortcutOutput": "Go to Output",
  "settings.shortcutSettings": "Go to Settings",
  "settings.reset": "Reset preferences",
  "settings.resetHint":
    "Clears theme, language, output folder, watermark config, tokens, and recent files. Cannot be undone.",
  "settings.resetAction": "Reset to defaults",
  "settings.resetConfirm":
    "Reset all Lumark preferences to defaults? This clears your output folder, theme, language, watermark settings, tokens, and recent files. This cannot be undone.",
  "settings.aboutTagline": "Local desktop watermark studio",
  "settings.aboutBy": "by {author}",

  // Workspace strip — collapse / expand
  "workspace.collapse": "Collapse",
  "workspace.expand": "Expand",

  // Visible inspector — palette + stroke + custom position
  "inspector.palette": "Quick palette",
  "inspector.stroke": "Stroke",
  "inspector.strokeOn": "On",
  "inspector.strokeOff": "Off",
  "inspector.strokeHint":
    "Adds an outline around the text. Set width to 0 to turn it off.",
  "inspector.strokeWidth": "Stroke width",
  "inspector.strokeColor": "Stroke color",
  "inspector.strokeOpacity": "Stroke opacity",
  "inspector.positionCustom": "Custom",
  "inspector.positionCustomHint":
    "Watermark follows your drag. Click any grid cell to snap back to a preset.",
  "inspector.marginIgnoredCustom":
    "Margin doesn't apply to a Custom anchor.",
  "preview.dragHint": "Drag to move the watermark",

  // Per-image overrides
  "inspector.global": "Global",
  "inspector.perImage": "Per-image",
  "inspector.perImageHint": "Changes apply to this image only",

  // Profiles
  "profile.save": "Save profile",
  "profile.load": "Load profile",
  "profile.saved": "Profile saved",
  "profile.loaded": "Profile loaded",
  "profile.saveError": "Could not save profile: {error}",
  "profile.loadError": "Could not load profile: {error}",

  // Tile/repeat
  "inspector.tile": "Tile / repeat",
  "inspector.tileEnable": "Repeat across image",
  "inspector.tileHint":
    "Stamps the text in a grid across the entire image — the strongest anti-screenshot pattern.",
  "inspector.tileSpacing": "Spacing",
  "inspector.tileIgnoresPlacement":
    "Tile mode fills the whole image. Position and margin are ignored.",

  // Settings — cache management
  "settings.cache": "Cache",
  "settings.cacheHint":
    "Lumark caches thumbnails and previews locally for speed.",
  "settings.cacheSize": "{count} files · {size}",
  "settings.cacheEmpty": "Cache is empty",
  "settings.cacheOpen": "Open folder",
  "settings.cacheClear": "Clear cache",
  "settings.cacheClearConfirm":
    "Delete all cached thumbnails and previews? They will be regenerated when you load images.",
  "settings.cacheCleared": "Cleared {size} from cache",

  // Settings — licenses
  "settings.licenses": "Open-source licenses",
  "settings.licensesHint":
    "Lumark includes Inter, Noto Sans TC and two small supplements made from Noto Sans, all under the SIL Open Font License v1.1.",
  "settings.licensesShow": "Show license",
  "settings.licensesHide": "Hide license",

  // Drag-drop folder support
  "empty.dragHintFolder": "…or drag images or folders anywhere into this window",

  // First run, looks, automatic ink, imports
  "empty.markLabel": "Your mark",
  "empty.markHint":
    "Light or dark ink is chosen for each picture. You can fine-tune everything later.",
  "empty.samples": "Your mark on sample pictures",
  "empty.sample.bright": "Bright sample: snowy hills",
  "empty.sample.dark": "Dark sample: a town at night",
  "empty.sample.busy": "Busy sample: leaves and petals",
  "import.progress": "Opening {current} of {total}",
  "looks.title": "Look",
  "looks.hint": "Sets size, color and position together. Marks are enlarged in these samples.",
  "looks.sampleText": "© Your name",
  "looks.signature": "Signature",
  "looks.quiet": "Quiet",
  "looks.center": "Centered",
  "looks.pattern": "Pattern",
  "looks.stamp": "Red stamp",
  "inspector.autoInk": "Light or dark, automatically",
  "inspector.autoInkHint":
    "Picks the ink that reads best on each picture and adds a soft edge only where it is needed.",
  "inspector.pickScreen": "Pick a color from the screen",
  "inspector.pickCanvas": "Pick a color from the picture",
  "preview.moveHint": "Use the arrow keys to move the mark.",
  "preview.cutOff": "Part of the mark is outside the picture",
  "export.fillToken": "Replace {token} in the watermark text first.",
  "export.cannotDraw": "Lumark has no letters for: {characters}. Remove or replace them.",
  "toast.loadNothing": "No PNG, JPG or WebP pictures were found there.",
  "toast.loadFailed": "Could not open the images: {error}",
  "imageWm.loadFailed": "Could not open the logo {name}",
  "presets.fillIn": "Fill in: {field}",
  "presets.delete": "Delete preset",
  "presets.deleteConfirm": "Delete the preset “{name}”?",
  "export.unmarkedImage": "{name} has no watermark. Add text to it or leave it out.",
  "export.badFilename": "File names cannot contain / \\ : * ? \" < > |",
  "error.unsupported": "Lumark cannot read this as a PNG, JPG or WebP picture.",
  "error.unreadable": "The file could not be read. It may be damaged, moved or deleted.",
  "error.write": "The file could not be saved. Check the free space and whether the folder is writable.",
  "error.folder": "The output folder cannot be opened. Choose it again.",
  "error.logo": "The logo could not be opened. Choose it again.",
  "error.noMark": "This picture has no watermark.",
  "error.textTooLarge": "The text is too long for this size. Shorten it or make it smaller.",
  "token.eg": "e.g. {example}",
  "token.purpose.example": "ID check",
  "token.platform.example": "Etsy",
  "token.name.example": "Alex Snow",
  "token.handle.example": "@alexsnow",
  "token.date.example": "2026-12-24",
  "preset.id-verification": "ID verification",
  "preset.id-verification.text": "For {purpose} only\n{date}",
  "preset.platform-only": "One platform only",
  "preset.platform-only.text": "For use on {platform} only\n{name} · {date}",
  "preset.contract-review": "Contract review",
  "preset.contract-review.text": "For contract review — do not copy\n{name} · {date}",
  "preset.portfolio": "Portfolio",
  "preset.portfolio.text": "© {name}",
  "preset.no-reuse": "No reposting",
  "preset.no-reuse.text": "Do not repost · {handle}",
  "preset.social-post": "Social post",
  "preset.social-post.text": "{handle}",
  "preset.bank-account": "Bank account opening",
  "preset.bank-account.text": "For opening a {purpose} account only\n{name} · {date}",
  "preset.visa-application": "Visa application",
  "preset.visa-application.text": "For {purpose} visa application only\n{name} · {date}",
  "position.top-left": "Top left",
  "position.top-center": "Top center",
  "position.top-right": "Top right",
  "position.center-left": "Center left",
  "position.center": "Center",
  "position.center-right": "Center right",
  "position.bottom-left": "Bottom left",
  "position.bottom-center": "Bottom center",
  "position.bottom-right": "Bottom right",
  "color.black": "Black",
  "color.charcoal": "Charcoal",
  "color.slate": "Slate",
  "color.stone": "Stone gray",
  "color.softGray": "Soft gray",
  "color.white": "White",
  "color.red": "Red",
  "color.orange": "Orange",
  "color.amber": "Amber",
  "color.green": "Green",
  "color.teal": "Teal",
  "color.blue": "Blue",
  "color.indigo": "Indigo",
  "color.violet": "Violet",
  "color.pink": "Pink",
  "color.rose": "Rose",
};

const ja: Dict = {
  // Sidebar
  "nav.workspace": "ワークスペース",
  "nav.presets": "プリセット",
  "nav.output": "出力",
  "nav.settings": "設定",
  "nav.localOnly": "ローカル処理のみ · クラウド・ログイン不要",

  // Empty workbench
  "empty.dropToStart": "ドロップして開始",
  "empty.trust": "ローカルのみ · アップロード・アカウント不要",
  "empty.title": "公開する前に、作品へ名前を",
  "empty.body": "透かしの文字を入力して、画像をドロップするだけ。元のファイルは変更されず、データがこの端末の外に出ることもありません。",
  "empty.browse": "ファイルを選択",
  "empty.preset": "プリセットを選ぶ",
  "empty.recent": "最近使ったファイル",
  "empty.clearRecent": "履歴をクリア",
  "empty.reopenAll": "最近の {n} 件を再オープン",

  // Workspace strip
  "workspace.images": "画像",
  "workspace.addMore": "追加",
  "workspace.add": "画像を追加",
  "workspace.clear": "すべて消去",
  "workspace.clearConfirm":
    "ワークスペースに読み込んだ画像をすべて取り除きますか？ディスク上のファイルはそのまま残ります。",
  "workspace.remove": "削除",

  // Preview
  "preview.selectImage": "プレビューする画像を選択してください",
  "preview.unavailableTitle": "プレビューを表示できません",
  "preview.unavailableBody":
    "この画像をプレビュー表示できませんでした。書き出しでは元のファイルを使用します。",
  "preview.warmingEngine": "プレビューエンジンを起動中…",
  "preview.preparing": "プレビューを準備中…",

  // Inspector
  "inspector.kicker": "透かし",
  "inspector.title": "表示透かし",
  "inspector.text": "テキスト",
  "inspector.textPlaceholder": "表示する透かし文字を入力…",
  "inspector.textHint":
    "プレビューと書き出しの両方に反映されます。非表示透かしのテキストは別管理です。",
  "inspector.style": "スタイル",
  "inspector.placement": "配置",
  "inspector.fontSize": "サイズ",
  "inspector.color": "色",
  "inspector.opacity": "不透明度",
  "inspector.rotation": "回転",
  "inspector.position": "位置",
  "inspector.margin": "余白",

  // Image watermark
  "imageWm.title": "画像オーバーレイ",
  "imageWm.enable": "画像オーバーレイを有効化",
  "imageWm.enableHint": "すべての書き出し画像にロゴや署名画像を合成します。",
  "imageWm.chooseLogo": "画像を選択…",
  "imageWm.removeLogo": "削除",
  "imageWm.scale": "スケール",
  "imageWm.opacity": "不透明度",
  "imageWm.position": "位置",
  "imageWm.margin": "余白",
  "imageWm.noLogo": "画像未選択",
  "imageWm.logoLoaded": "ロゴを読み込みました",

  // Hidden mark (LSB steganography)
  "hidden.title": "非表示透かし",
  "hidden.metaLsb": "LSB · PNG のみ",
  "hidden.about":
    "LSB ステガノグラフィで画像のピクセルに非表示テキストを埋め込みます。可逆形式（PNG）でのみ保持されます。JPEG / 非可逆 WebP では失われます。",
  "hidden.enable": "非表示透かしを有効化",
  "hidden.enableHint": "書き出し時にピクセルデータにテキストを埋め込みます。出力は PNG に強制されます。",
  "hidden.mode": "モード",
  "hidden.modeEmbed": "埋め込み",
  "hidden.modeExtract": "抽出",
  "hidden.text": "非表示テキスト",
  "hidden.textPlaceholder": "見えない形で埋め込む文字…",
  "hidden.textHint": "表示透かしのテキストとは独立しています。",
  "hidden.pngNotice":
    "非表示透かしは可逆エンコーディングが必要です。形式設定にかかわらず、出力は PNG として保存されます。",
  "hidden.extractChoose": "画像を選択…",
  "hidden.extractButton": "抽出する",
  "hidden.extractResult": "抽出テキスト",
  "hidden.extractEmpty": "この画像に非表示メッセージは見つかりませんでした。",
  "hidden.extractError": "抽出に失敗: {error}",
  "hidden.capacity": "容量: 約 {bytes} 文字",

  // Action bar
  "action.image": "枚",
  "action.images": "枚",
  "action.clearSelection": "選択を解除",
  "action.export": "書き出す",
  "action.exporting": "書き出し中…",
  "action.exportComing": "非表示テキストを埋め込むには Inspector で有効化してください",

  // Export flow
  "export.needImages": "書き出すには画像を 1 枚以上読み込んでください。",
  "export.needWatermark": "テキストを入力するか、画像オーバーレイを有効にしてください。",
  "export.needFolder": "先に出力フォルダを選択してください。",
  "export.summary": "{ok} / {total} 件成功",
  "export.progress": "{current} / {total}",
  "export.hiddenMarkNote":
    "非表示透かしが有効 — LSB データを保持するため出力は PNG として保存されます。",
  "export.successOne": "{path} に書き出しました",
  "export.failedOne": "失敗",
  "export.openFolder": "フォルダを開く",
  "export.runAgain": "もう一度",
  "export.clearResults": "クリア",
  "export.error": "書き出しエラー",

  // Presets
  "presets.kicker": "プリセット",
  "presets.title": "透かしのための語彙集",
  "presets.body":
    "各プリセットは、ローカルに保存された Token 値を使って、表示透かしと非表示透かしを同時に埋めます。",
  "presets.howItWorksTitle": "プリセットの仕組み",
  "presets.how1":
    "プリセットは「表示透かしのテンプレート」と「非表示透かしのテンプレート」、それに推奨スタイルの組み合わせです。",
  "presets.how2":
    "「適用」を押すと、Token の値がテンプレートに差し込まれ、スタイルがワークスペースにコピーされます。",
  "presets.how3":
    "適用後は自動的にワークスペースが開き、画像上で結果を確認できます。",
  "presets.tokenValues": "Token の値",
  "presets.tokenHint": "この端末に保存されます",
  "presets.tokensExplainer": "使う項目だけ入力してください。表示テキストに必要な項目が埋まると適用できます。",
  "presets.apply": "適用",
  "presets.applied": "適用済み",
  "presets.visible": "表示",
  "presets.hidden": "非表示",
  "presets.previewAlt": "プレビュー",

  // Save as preset
  "presets.saveTitle": "プリセットとして保存",
  "presets.saveHint":
    "現在の透かしテキストとスタイルをカスタムプリセットとして保存し、後で再利用できます。",
  "presets.saveName": "プリセット名",
  "presets.saveNamePlaceholder": "例: ポートフォリオ用",
  "presets.saveAction": "保存",
  "presets.saveSuccess": "プリセットを保存しました",

  // Toasts
  "toast.dismiss": "閉じる",
  "toast.exportOne": "{count} 枚の画像を {folder} に書き出しました",
  "toast.exportMany": "{count} 枚の画像を {folder} に書き出しました",
  "toast.exportPartial": "{total} 枚中 {ok} 枚を書き出し — 詳細は出力ページ",
  "toast.exportFailed": "書き出しに失敗: {error}",
  "toast.showInFolder": "フォルダを開く",
  "toast.loadSkippedOne": "{name} を開けませんでした — {reason}",
  "toast.loadSkippedMany":
    "{count} 個のファイルを開けませんでした（例: {first}） — リストをご確認ください",
  "presets.footer":
    "プリセットはテキストを埋めるだけ — 書き出す前にワークスペースで結果を確認してください。",
  "presets.cat.verification": "本人確認",
  "presets.cat.protection": "作品保護",
  "presets.cat.social": "SNS 投稿",
  "presets.cat.custom": "カスタム",
  "presets.cat.verificationDesc":
    "本人確認、契約書、口座開設、ビザ申請などの用途。大きく・高不透明度・中央配置。",
  "presets.cat.protectionDesc":
    "ポートフォリオやクリエイター向けの控えめな著作権表示。",
  "presets.cat.socialDesc":
    "SNS 投稿向けの軽いハンドル表記。",
  "presets.cat.customDesc": "自分で保存したプリセット。",

  // Token field labels
  "token.purpose": "用途",
  "token.platform": "プラットフォーム",
  "token.name": "名前",
  "token.handle": "ハンドル / ID",
  "token.date": "日付",

  // Output
  "output.kicker": "出力",
  "output.title": "ファイルの保存先",
  "output.body":
    "Lumark が透かし入り画像をどのように保存するかを設定します。表示透かしの書き出しはローカルファイルとして保存され、元画像は上書きされません。",
  "output.destination": "保存先",
  "output.destinationHint": "この端末のローカルフォルダ。",
  "output.notSelected": "未選択",
  "output.choose": "選択",
  "output.format": "形式",
  "output.formatHint":
    "WebP は可逆のみ。品質スライダーは JPG でのみ有効です。",
  "output.quality": "品質",
  "output.pngLossless": "PNG は常に可逆です。",
  "output.webpLossless":
    "v0.1 の WebP は可逆のみ — 品質設定は固定です。",
  "output.filename": "ファイル名",
  "output.filenameHint":
    "命名規則を選択。Lumark は元ファイルを上書きしません。",
  "output.filenameExample": "例",
  "output.prefix": "プレフィックス",
  "output.suffix": "サフィックス",
  "output.metadata": "メタデータ",
  "output.metadataHint":
    "EXIF 保持は今後のリリースで対応予定です。",
  "output.exifLabel": "EXIF を保持",
  "output.exifHint": "近日対応 · v0.1 では無効。",
  "output.readyTitle": "書き出し準備完了",
  "output.readyEmpty":
    "ワークスペースに画像を読み込むと、書き出される内容が表示されます。",
  "output.readyQueued":
    "{count}{imageWord} を準備 · {format} · {filename}",
  "output.sizeEstimate": "推定 〜{size} / 画像",
  "output.formatPng": "PNG",
  "output.formatJpg": "JPG",
  "output.formatWebp": "WebP",
  "output.formatPngNote": "可逆",
  "output.formatJpgNote": "品質ベース",
  "output.formatWebpNote": "可逆のみ",
  "output.formatPdf": "PDF",
  "output.formatPdfNote": "単ページ",

  // Settings
  "settings.kicker": "環境設定",
  "settings.title": "設定",
  "settings.body":
    "日常のデスクトップ作業のための静かなデフォルト。すべてこの端末内で完結します。",
  "settings.appearance": "外観",
  "settings.appearanceHint":
    "システムに合わせる、または固定の Lumark テーマを選択します。",
  "settings.themeSystem": "システム",
  "settings.themeLight": "ライト",
  "settings.themeDark": "ダーク",
  "settings.language": "言語",
  "settings.languageHint":
    "Lumark の UI 言語。Token フィールドのラベルも切り替わります。",
  "settings.langEn": "English",
  "settings.langJa": "日本語",
  "settings.langZhTw": "繁體中文",
  "settings.langZhCn": "简体中文",
  "settings.defaultFormat": "既定の出力形式",
  "settings.defaultFormatHint":
    "出力ページで使用。WebP は可逆のみのままです。",
  "settings.localFirst": "ローカル優先",
  "settings.localFirstHint":
    "Lumark は画像をアップロードせず、アカウントも不要です。",
  "settings.fact1": "クラウドへの送信なし",
  "settings.fact2": "アカウントなし · テレメトリなし",
  "settings.fact3":
    "パスとメタデータのみ — 画像の base64 はメモリに置きません",
  "settings.experimental": "実験的機能",
  "settings.experimentalHint":
    "先行表示のみ。実装が整うまで無効のままです。",
  "settings.invisibleLabel": "非表示透かしの処理",
  "settings.invisibleHint":
    "LSB ステガノグラフィで非表示テキストを PNG ピクセルに埋め込みます。",
  "settings.shortcuts": "キーボードショートカット",
  "settings.shortcutsHint":
    "入力欄を編集中は無効になります。プラットフォームの主要修飾キーを使います。",
  "settings.shortcutOpen": "画像を開く",
  "settings.shortcutExport": "書き出す",
  "settings.shortcutWorkspace": "ワークスペースへ",
  "settings.shortcutPresets": "プリセットへ",
  "settings.shortcutOutput": "出力へ",
  "settings.shortcutSettings": "設定へ",
  "settings.reset": "設定をリセット",
  "settings.resetHint":
    "テーマ、言語、出力フォルダ、透かし設定、トークン、最近のファイルをすべて消去します。元に戻せません。",
  "settings.resetAction": "既定値にリセット",
  "settings.resetConfirm":
    "Lumark のすべての設定を既定値に戻しますか?出力フォルダ、テーマ、言語、透かし設定、トークン、最近のファイルがすべて消去されます。この操作は元に戻せません。",
  "settings.aboutTagline": "ローカル・デスクトップ透かしスタジオ",
  "settings.aboutBy": "{author} 作",

  // Workspace strip — collapse / expand
  "workspace.collapse": "折りたたむ",
  "workspace.expand": "展開する",

  // Visible inspector — palette + stroke + custom position
  "inspector.palette": "クイックパレット",
  "inspector.stroke": "縁取り",
  "inspector.strokeOn": "オン",
  "inspector.strokeOff": "オフ",
  "inspector.strokeHint":
    "文字に縁取りを追加します。幅を 0 にすると無効になります。",
  "inspector.strokeWidth": "縁取りの太さ",
  "inspector.strokeColor": "縁取りの色",
  "inspector.strokeOpacity": "縁取りの不透明度",
  "inspector.positionCustom": "自由配置",
  "inspector.positionCustomHint":
    "ドラッグで透かしを移動。任意の9マスをクリックすればプリセット位置に戻ります。",
  "inspector.marginIgnoredCustom":
    "自由配置では余白は適用されません。",
  "preview.dragHint": "ドラッグで透かしを移動",

  // Per-image overrides
  "inspector.global": "全体設定",
  "inspector.perImage": "個別設定",
  "inspector.perImageHint": "変更はこの画像のみに適用されます",

  // Profiles
  "profile.save": "プロファイルを保存",
  "profile.load": "プロファイルを読み込む",
  "profile.saved": "プロファイルを保存しました",
  "profile.loaded": "プロファイルを読み込みました",
  "profile.saveError": "プロファイルを保存できませんでした: {error}",
  "profile.loadError": "プロファイルを読み込めませんでした: {error}",

  // Tile/repeat
  "inspector.tile": "タイル / 繰り返し",
  "inspector.tileEnable": "画像全体に繰り返す",
  "inspector.tileHint":
    "テキストを格子状に画像全体にスタンプします。スクリーンショット防止に最も効果的なパターンです。",
  "inspector.tileSpacing": "間隔",
  "inspector.tileIgnoresPlacement":
    "タイルモードでは画像全体に配置されます。位置と余白は無視されます。",

  "settings.cache": "キャッシュ",
  "settings.cacheHint":
    "Lumark は高速表示のためにサムネイルとプレビューをローカルにキャッシュします。",
  "settings.cacheSize": "{count} ファイル · {size}",
  "settings.cacheEmpty": "キャッシュは空です",
  "settings.cacheOpen": "フォルダを開く",
  "settings.cacheClear": "キャッシュを消去",
  "settings.cacheClearConfirm":
    "キャッシュされたサムネイルとプレビューをすべて削除しますか?画像を読み込むと再生成されます。",
  "settings.cacheCleared": "キャッシュから {size} を解放しました",
  "settings.licenses": "オープンソースライセンス",
  "settings.licensesHint":
    "Lumark は Inter、Noto Sans TC、および Noto Sans から作成した 2 つの補助フォントを、SIL Open Font License v1.1 のもとで同梱しています。",
  "settings.licensesShow": "ライセンスを表示",
  "settings.licensesHide": "ライセンスを隠す",
  "empty.dragHintFolder": "…または画像やフォルダをウィンドウの好きな場所にドラッグ",

  // First run, looks, automatic ink, imports
  "empty.markLabel": "透かしの文字",
  "empty.markHint": "文字の明暗は画像ごとに自動で選ばれます。細かい調整は後からできます。",
  "empty.samples": "サンプル画像での表示例",
  "empty.sample.bright": "明るいサンプル：雪の丘",
  "empty.sample.dark": "暗いサンプル：夜の街",
  "empty.sample.busy": "細かい柄のサンプル：葉と花びら",
  "import.progress": "読み込み中 {current} / {total}",
  "looks.title": "仕上がり",
  "looks.hint": "サイズ・色・位置をまとめて設定します。サンプルの透かしは拡大表示です。",
  "looks.sampleText": "© あなたの名前",
  "looks.signature": "サイン",
  "looks.quiet": "ひかえめ",
  "looks.center": "中央",
  "looks.pattern": "くり返し",
  "looks.stamp": "赤いスタンプ",
  "inspector.autoInk": "明暗を自動で選ぶ",
  "inspector.autoInkHint": "画像ごとに読みやすい方の色を選び、必要なところだけ柔らかい縁を加えます。",
  "inspector.pickScreen": "画面から色を取得",
  "inspector.pickCanvas": "画像から色を取得",
  "preview.moveHint": "矢印キーで透かしを移動できます。",
  "preview.cutOff": "透かしの一部が画像からはみ出しています",
  "export.fillToken": "透かし文字の {token} を実際の内容に置き換えてください。",
  "export.cannotDraw": "表示できない文字があります：{characters}。削除するか、別の文字に置き換えてください。",
  "toast.loadNothing": "PNG・JPG・WebP の画像が見つかりませんでした。",
  "toast.loadFailed": "画像を開けませんでした: {error}",
  "imageWm.loadFailed": "ロゴ {name} を開けませんでした",
  "presets.fillIn": "{field}を入力",
  "presets.delete": "プリセットを削除",
  "presets.deleteConfirm": "プリセット「{name}」を削除しますか？",
  "export.unmarkedImage": "{name} に透かしがありません。文字を入れるか、書き出しから外してください。",
  "export.badFilename": "ファイル名に / \\ : * ? \" < > | は使えません。",
  "error.unsupported": "PNG・JPG・WebP の画像として読み込めません。",
  "error.unreadable": "ファイルを読み込めません。破損しているか、移動・削除された可能性があります。",
  "error.write": "ファイルを保存できません。空き容量と、フォルダに書き込めるかを確認してください。",
  "error.folder": "出力フォルダを開けません。もう一度選択してください。",
  "error.logo": "ロゴを開けません。もう一度選択してください。",
  "error.noMark": "この画像には透かしがありません。",
  "error.textTooLarge": "このサイズには文字が長すぎます。文字を短くするか、小さくしてください。",
  "token.eg": "例：{example}",
  "token.purpose.example": "本人確認",
  "token.platform.example": "メルカリ",
  "token.name.example": "山田 花子",
  "token.handle.example": "@hanako",
  "token.date.example": "2026-12-24",
  "preset.id-verification": "本人確認書類",
  "preset.id-verification.text": "{purpose}専用\n{date}",
  "preset.platform-only": "特定サービス専用",
  "preset.platform-only.text": "{platform} 専用\n{name} · {date}",
  "preset.contract-review": "契約書の確認",
  "preset.contract-review.text": "契約確認用 — 転載禁止\n{name} · {date}",
  "preset.portfolio": "ポートフォリオ",
  "preset.portfolio.text": "© {name}",
  "preset.no-reuse": "無断転載禁止",
  "preset.no-reuse.text": "無断転載禁止 {handle}",
  "preset.social-post": "SNS 投稿",
  "preset.social-post.text": "{handle}",
  "preset.bank-account": "銀行口座の開設",
  "preset.bank-account.text": "{purpose} 口座開設専用\n{name} · {date}",
  "preset.visa-application": "ビザ申請",
  "preset.visa-application.text": "{purpose} ビザ申請専用\n{name} · {date}",
  "position.top-left": "左上",
  "position.top-center": "上中央",
  "position.top-right": "右上",
  "position.center-left": "左中央",
  "position.center": "中央",
  "position.center-right": "右中央",
  "position.bottom-left": "左下",
  "position.bottom-center": "下中央",
  "position.bottom-right": "右下",
  "color.black": "黒",
  "color.charcoal": "チャコール",
  "color.slate": "スレート",
  "color.stone": "ストーングレー",
  "color.softGray": "淡いグレー",
  "color.white": "白",
  "color.red": "赤",
  "color.orange": "オレンジ",
  "color.amber": "アンバー",
  "color.green": "緑",
  "color.teal": "ティール",
  "color.blue": "青",
  "color.indigo": "藍色",
  "color.violet": "紫",
  "color.pink": "ピンク",
  "color.rose": "ローズ",
};

const zhTW: Dict = {
  // Sidebar
  "nav.workspace": "工作區",
  "nav.presets": "預設範本",
  "nav.output": "輸出",
  "nav.settings": "設定",
  "nav.localOnly": "本機處理 · 無雲端、無登入",

  // Empty workbench
  "empty.dropToStart": "放開以開始",
  "empty.trust": "本機處理 · 不上傳、不註冊",
  "empty.title": "分享作品之前，先留下你的名字",
  "empty.body": "輸入浮水印文字，再把圖片拖進來。原始檔案不會被更動，任何資料都不會離開這部裝置。",
  "empty.browse": "瀏覽檔案",
  "empty.preset": "選擇範本",
  "empty.recent": "最近使用",
  "empty.clearRecent": "清除最近紀錄",
  "empty.reopenAll": "重新開啟最近 {n} 個",

  // Workspace strip
  "workspace.images": "圖片",
  "workspace.addMore": "新增",
  "workspace.add": "加入圖片",
  "workspace.clear": "全部清除",
  "workspace.clearConfirm":
    "要把工作區裡的所有圖片移除嗎？磁碟上的檔案不會被動到。",
  "workspace.remove": "移除",

  // Preview
  "preview.selectImage": "選擇一張圖片以預覽",
  "preview.unavailableTitle": "無法顯示預覽",
  "preview.unavailableBody":
    "這張本機圖片無法在預覽中顯示。匯出時仍會使用原始檔案。",
  "preview.warmingEngine": "正在啟動預覽引擎…",
  "preview.preparing": "正在準備預覽…",

  // Inspector
  "inspector.kicker": "浮水印",
  "inspector.title": "可見浮水印",
  "inspector.text": "文字",
  "inspector.textPlaceholder": "輸入可見浮水印…",
  "inspector.textHint": "會同時套用到預覽與匯出。隱藏浮水印文字另外設定。",
  "inspector.style": "樣式",
  "inspector.placement": "位置",
  "inspector.fontSize": "字級",
  "inspector.color": "顏色",
  "inspector.opacity": "透明度",
  "inspector.rotation": "旋轉",
  "inspector.position": "位置",
  "inspector.margin": "邊距",

  // Image watermark
  "imageWm.title": "圖片浮水印",
  "imageWm.enable": "啟用圖片浮水印",
  "imageWm.enableHint": "將 Logo 或簽名圖片合成到每張匯出的圖片上。",
  "imageWm.chooseLogo": "選擇圖片…",
  "imageWm.removeLogo": "移除",
  "imageWm.scale": "縮放",
  "imageWm.opacity": "不透明度",
  "imageWm.position": "位置",
  "imageWm.margin": "邊距",
  "imageWm.noLogo": "尚未選擇圖片",
  "imageWm.logoLoaded": "已載入 Logo",

  // Hidden mark (LSB steganography)
  "hidden.title": "隱藏浮水印",
  "hidden.metaLsb": "LSB · 僅限 PNG",
  "hidden.about":
    "使用 LSB 隱寫術將不可見的文字資料嵌入圖片像素中。僅在無損格式（PNG）中保留。JPEG / 有損 WebP 會破壞嵌入資料。",
  "hidden.enable": "啟用隱藏浮水印",
  "hidden.enableHint": "匯出時將文字嵌入像素資料中。輸出強制為 PNG。",
  "hidden.mode": "模式",
  "hidden.modeEmbed": "嵌入",
  "hidden.modeExtract": "擷取",
  "hidden.text": "隱藏文字",
  "hidden.textPlaceholder": "要隱藏寫入的文字…",
  "hidden.textHint": "與可見浮水印文字完全獨立。",
  "hidden.pngNotice":
    "隱藏浮水印需要無損編碼。無論您的格式設定為何，輸出都會儲存為 PNG。",
  "hidden.extractChoose": "選擇圖片…",
  "hidden.extractButton": "擷取",
  "hidden.extractResult": "擷取到的文字",
  "hidden.extractEmpty": "在此圖片中未找到隱藏訊息。",
  "hidden.extractError": "擷取失敗：{error}",
  "hidden.capacity": "容量：約 {bytes} 個字元",

  // Action bar
  "action.image": "張圖片",
  "action.images": "張圖片",
  "action.clearSelection": "取消選取",
  "action.export": "匯出",
  "action.exporting": "正在匯出…",
  "action.exportComing": "在 Inspector 中啟用隱藏浮水印以嵌入不可見文字",

  // Export flow
  "export.needImages": "請先載入至少一張圖片再匯出。",
  "export.needWatermark": "請先輸入文字或啟用圖片浮水印。",
  "export.needFolder": "請先選擇輸出資料夾。",
  "export.summary": "{ok} / {total} 張成功",
  "export.progress": "{current} / {total}",
  "export.hiddenMarkNote":
    "隱藏浮水印已啟用 — 輸出將儲存為 PNG 以保留 LSB 資料。",
  "export.successOne": "已寫入 {path}",
  "export.failedOne": "失敗",
  "export.openFolder": "開啟資料夾",
  "export.runAgain": "再次匯出",
  "export.clearResults": "清除結果",
  "export.error": "匯出錯誤",

  // Presets
  "presets.kicker": "預設範本",
  "presets.title": "為浮水印準備的範本語言",
  "presets.body":
    "每個範本會用你在本機輸入的 Token,同時填入可見浮水印與隱藏浮水印。",
  "presets.howItWorksTitle": "預設範本怎麼運作",
  "presets.how1":
    "每個範本由「可見浮水印模板」與「隱藏浮水印模板」搭配建議的樣式組成。",
  "presets.how2":
    "套用時,Token 值會填入模板,樣式則複製到你的工作區。",
  "presets.how3":
    "套用後 Lumark 會自動切到工作區,讓你在圖片上檢視結果。",
  "presets.tokenValues": "Token 值",
  "presets.tokenHint": "保存在這部裝置上",
  "presets.tokensExplainer": "只填你會用到的欄位。可見文字所需的欄位都填好後，就能套用範本。",
  "presets.apply": "套用",
  "presets.applied": "已套用",
  "presets.visible": "可見",
  "presets.hidden": "隱藏",
  "presets.previewAlt": "預覽",

  // Save as preset
  "presets.saveTitle": "儲存為範本",
  "presets.saveHint":
    "將目前的浮水印文字和樣式儲存為自訂範本，以便日後重複使用。",
  "presets.saveName": "範本名稱",
  "presets.saveNamePlaceholder": "例：作品集標記",
  "presets.saveAction": "儲存",
  "presets.saveSuccess": "範本已儲存",

  // Toasts
  "toast.dismiss": "關閉",
  "toast.exportOne": "已將 {count} 張圖片匯出到 {folder}",
  "toast.exportMany": "已將 {count} 張圖片匯出到 {folder}",
  "toast.exportPartial": "{total} 張中匯出 {ok} 張 — 詳情見輸出頁面",
  "toast.exportFailed": "匯出失敗：{error}",
  "toast.showInFolder": "開啟資料夾",
  "toast.loadSkippedOne": "無法開啟 {name} — {reason}",
  "toast.loadSkippedMany":
    "有 {count} 個檔案無法開啟（例如 {first}） — 請檢查檔案清單",
  "presets.footer":
    "範本只填入文字 — 匯出前請先在工作區確認結果。",
  "presets.cat.verification": "身份驗證",
  "presets.cat.protection": "作品保護",
  "presets.cat.social": "社群媒體",
  "presets.cat.custom": "自訂",
  "presets.cat.verificationDesc":
    "用於身份驗證、合約、開戶與簽證等流程。字級較大、不透明度高、置中。",
  "presets.cat.protectionDesc":
    "適合作品集與創作者使用的低調著作權標示。",
  "presets.cat.socialDesc":
    "社群貼文常見的輕量帳號標示。",
  "presets.cat.customDesc": "你自己儲存的範本。",

  // Token field labels
  "token.purpose": "用途",
  "token.platform": "平台",
  "token.name": "姓名",
  "token.handle": "帳號 / ID",
  "token.date": "日期",

  // Output
  "output.kicker": "輸出",
  "output.title": "檔案儲存位置",
  "output.body":
    "設定 Lumark 如何儲存加上浮水印的圖片。可見浮水印會寫成真正的本機檔案,且不會覆蓋原圖。",
  "output.destination": "儲存位置",
  "output.destinationHint": "選擇本機的資料夾。",
  "output.notSelected": "尚未選擇",
  "output.choose": "選擇",
  "output.format": "格式",
  "output.formatHint": "WebP 為無損格式,JPG 才會使用品質滑桿。",
  "output.quality": "品質",
  "output.pngLossless": "PNG 永遠無損。",
  "output.webpLossless": "v0.1 的 WebP 只支援無損 — 品質設定固定。",
  "output.filename": "檔名",
  "output.filenameHint": "選一個命名規則。Lumark 不會覆蓋原檔。",
  "output.filenameExample": "範例",
  "output.prefix": "前綴",
  "output.suffix": "後綴",
  "output.metadata": "中繼資料",
  "output.metadataHint": "EXIF 保留會在後續版本加入。",
  "output.exifLabel": "保留 EXIF",
  "output.exifHint": "即將推出 · v0.1 暫停。",
  "output.readyTitle": "已可匯出",
  "output.readyEmpty":
    "請先在工作區載入圖片,以查看將會匯出的內容。",
  "output.readyQueued":
    "已準備 {count} {imageWord} · {format} · {filename}",
  "output.sizeEstimate": "預估每張約 {size}",
  "output.formatPng": "PNG",
  "output.formatJpg": "JPG",
  "output.formatWebp": "WebP",
  "output.formatPngNote": "無損",
  "output.formatJpgNote": "依品質",
  "output.formatWebpNote": "僅無損",
  "output.formatPdf": "PDF",
  "output.formatPdfNote": "單頁",

  // Settings
  "settings.kicker": "偏好設定",
  "settings.title": "設定",
  "settings.body":
    "為日常桌面工作保留安靜的預設值。所有資料都留在這部裝置上。",
  "settings.appearance": "外觀",
  "settings.appearanceHint": "跟隨系統,或自選 Lumark 的固定主題。",
  "settings.themeSystem": "系統",
  "settings.themeLight": "淺色",
  "settings.themeDark": "深色",
  "settings.language": "語言",
  "settings.languageHint":
    "Lumark 介面語言,Token 欄位的提示文字也會跟著切換。",
  "settings.langEn": "English",
  "settings.langJa": "日本語",
  "settings.langZhTw": "繁體中文",
  "settings.langZhCn": "简体中文",
  "settings.defaultFormat": "預設輸出格式",
  "settings.defaultFormatHint":
    "套用至輸出頁。WebP 仍維持無損。",
  "settings.localFirst": "本機優先",
  "settings.localFirstHint":
    "Lumark 不會上傳任何圖片,也不需要帳號。",
  "settings.fact1": "不上傳雲端",
  "settings.fact2": "無帳號、無遙測",
  "settings.fact3":
    "僅保留路徑與基本資料 — 不會在記憶體中存放圖片 base64",
  "settings.experimental": "實驗功能",
  "settings.experimentalHint":
    "預先展示,但會等到實作完成才開啟。",
  "settings.invisibleLabel": "隱藏浮水印處理",
  "settings.invisibleHint": "LSB 隱寫術將隱藏文字嵌入 PNG 像素中。",
  "settings.shortcuts": "鍵盤快捷鍵",
  "settings.shortcutsHint":
    "在輸入欄位內輸入時不會觸發。使用您系統的主要修飾鍵。",
  "settings.shortcutOpen": "開啟圖片",
  "settings.shortcutExport": "匯出",
  "settings.shortcutWorkspace": "前往工作區",
  "settings.shortcutPresets": "前往範本",
  "settings.shortcutOutput": "前往輸出",
  "settings.shortcutSettings": "前往設定",
  "settings.reset": "重設偏好",
  "settings.resetHint":
    "清除主題、語言、輸出資料夾、浮水印設定、Token 及最近檔案。無法復原。",
  "settings.resetAction": "回復預設值",
  "settings.resetConfirm":
    "確定要將 Lumark 所有偏好重設為預設值嗎?輸出資料夾、主題、語言、浮水印設定、Token、最近檔案都會被清除。此操作無法復原。",
  "settings.aboutTagline": "本機桌面浮水印工作室",
  "settings.aboutBy": "{author} 製作",

  // Workspace strip — collapse / expand
  "workspace.collapse": "收合",
  "workspace.expand": "展開",

  // Visible inspector — palette + stroke + custom position
  "inspector.palette": "快速色盤",
  "inspector.stroke": "邊框",
  "inspector.strokeOn": "啟用",
  "inspector.strokeOff": "停用",
  "inspector.strokeHint":
    "在文字外圍加上邊框。將寬度設為 0 即可關閉。",
  "inspector.strokeWidth": "邊框寬度",
  "inspector.strokeColor": "邊框顏色",
  "inspector.strokeOpacity": "邊框透明度",
  "inspector.positionCustom": "自由位置",
  "inspector.positionCustomHint":
    "浮水印跟著拖曳的位置走。點選任一格可回到預設位置。",
  "inspector.marginIgnoredCustom":
    "自由位置不會套用邊距。",
  "preview.dragHint": "拖曳以移動浮水印",

  // Per-image overrides
  "inspector.global": "全域",
  "inspector.perImage": "個別設定",
  "inspector.perImageHint": "變更僅套用至此圖片",

  // Profiles
  "profile.save": "儲存設定檔",
  "profile.load": "載入設定檔",
  "profile.saved": "設定檔已儲存",
  "profile.loaded": "設定檔已載入",
  "profile.saveError": "無法儲存設定檔：{error}",
  "profile.loadError": "無法載入設定檔：{error}",

  // Tile/repeat
  "inspector.tile": "平鋪 / 重複",
  "inspector.tileEnable": "在整張圖片上重複",
  "inspector.tileHint":
    "將文字以網格方式印滿整張圖片。這是最強的防截圖模式。",
  "inspector.tileSpacing": "間距",
  "inspector.tileIgnoresPlacement":
    "平鋪模式會填滿整張圖片。位置和邊距會被忽略。",

  "settings.cache": "快取",
  "settings.cacheHint":
    "Lumark 在本機快取縮圖和預覽以加速顯示。",
  "settings.cacheSize": "{count} 個檔案 · {size}",
  "settings.cacheEmpty": "快取為空",
  "settings.cacheOpen": "開啟資料夾",
  "settings.cacheClear": "清除快取",
  "settings.cacheClearConfirm":
    "要刪除所有快取的縮圖和預覽嗎？載入圖片時會重新產生。",
  "settings.cacheCleared": "已從快取清除 {size}",
  "settings.licenses": "開放原始碼授權",
  "settings.licensesHint":
    "Lumark 依 SIL Open Font License v1.1 條款內嵌 Inter、Noto Sans TC，以及兩個取自 Noto Sans 的補充字型。",
  "settings.licensesShow": "顯示授權條款",
  "settings.licensesHide": "隱藏授權條款",
  "empty.dragHintFolder": "…或者直接把圖片或資料夾拖到視窗任何地方",

  // First run, looks, automatic ink, imports
  "empty.markLabel": "浮水印文字",
  "empty.markHint": "每張圖片會自動選用淺色或深色文字，細節之後都能再調整。",
  "empty.samples": "浮水印在範例圖片上的效果",
  "empty.sample.bright": "明亮範例：雪景",
  "empty.sample.dark": "昏暗範例：夜晚的城鎮",
  "empty.sample.busy": "繁複範例：枝葉與花瓣",
  "import.progress": "正在開啟 {current} / {total}",
  "looks.title": "風格",
  "looks.hint": "一次設定大小、顏色與位置。範例中的浮水印經過放大。",
  "looks.sampleText": "© 你的名字",
  "looks.signature": "簽名",
  "looks.quiet": "低調",
  "looks.center": "置中",
  "looks.pattern": "滿版",
  "looks.stamp": "紅色印章",
  "inspector.autoInk": "自動選擇深淺",
  "inspector.autoInkHint": "為每張圖片選用最清楚的文字顏色，必要時才加上柔和邊緣。",
  "inspector.pickScreen": "從螢幕取色",
  "inspector.pickCanvas": "從圖片取色",
  "preview.moveHint": "可用方向鍵移動浮水印。",
  "preview.cutOff": "浮水印有一部分超出圖片",
  "export.fillToken": "請先把浮水印文字中的 {token} 換成實際內容。",
  "export.cannotDraw": "字型缺少這些字元：{characters}。請刪除或改用其他文字。",
  "toast.loadNothing": "找不到 PNG、JPG 或 WebP 圖片。",
  "toast.loadFailed": "無法開啟圖片：{error}",
  "imageWm.loadFailed": "無法開啟標誌圖片 {name}",
  "presets.fillIn": "請填寫：{field}",
  "presets.delete": "刪除範本",
  "presets.deleteConfirm": "要刪除範本「{name}」嗎？",
  "export.unmarkedImage": "{name} 還沒有浮水印。請加上文字，或不要匯出這張。",
  "export.badFilename": "檔名不能包含 / \\ : * ? \" < > |",
  "error.unsupported": "無法當作 PNG、JPG 或 WebP 圖片讀取。",
  "error.unreadable": "無法讀取檔案，可能已損壞、移動或刪除。",
  "error.write": "無法儲存檔案。請確認剩餘空間，以及資料夾是否可以寫入。",
  "error.folder": "無法開啟輸出資料夾，請重新選擇。",
  "error.logo": "無法開啟 Logo，請重新選擇。",
  "error.noMark": "這張圖片沒有浮水印。",
  "error.textTooLarge": "以這個大小來說文字太長了。請縮短文字或調小字級。",
  "token.eg": "例如：{example}",
  "token.purpose.example": "身分驗證",
  "token.platform.example": "蝦皮",
  "token.name.example": "王小明",
  "token.handle.example": "@ming",
  "token.date.example": "2026-12-24",
  "preset.id-verification": "身分驗證",
  "preset.id-verification.text": "僅供 {purpose} 使用\n{date}",
  "preset.platform-only": "限定平台",
  "preset.platform-only.text": "僅限 {platform} 平台使用\n{name} · {date}",
  "preset.contract-review": "合約審閱",
  "preset.contract-review.text": "合約審閱用 — 禁止轉載\n{name} · {date}",
  "preset.portfolio": "作品集",
  "preset.portfolio.text": "© {name}",
  "preset.no-reuse": "禁止轉載",
  "preset.no-reuse.text": "禁止轉載 {handle}",
  "preset.social-post": "社群貼文",
  "preset.social-post.text": "{handle}",
  "preset.bank-account": "銀行開戶",
  "preset.bank-account.text": "僅供 {purpose} 開戶使用\n{name} · {date}",
  "preset.visa-application": "簽證申請",
  "preset.visa-application.text": "僅供 {purpose} 簽證申請使用\n{name} · {date}",
  "position.top-left": "左上",
  "position.top-center": "上方置中",
  "position.top-right": "右上",
  "position.center-left": "左側置中",
  "position.center": "正中央",
  "position.center-right": "右側置中",
  "position.bottom-left": "左下",
  "position.bottom-center": "下方置中",
  "position.bottom-right": "右下",
  "color.black": "黑色",
  "color.charcoal": "炭灰",
  "color.slate": "石板灰",
  "color.stone": "岩灰",
  "color.softGray": "淺灰",
  "color.white": "白色",
  "color.red": "紅色",
  "color.orange": "橙色",
  "color.amber": "琥珀色",
  "color.green": "綠色",
  "color.teal": "藍綠色",
  "color.blue": "藍色",
  "color.indigo": "靛藍",
  "color.violet": "紫色",
  "color.pink": "粉紅色",
  "color.rose": "玫瑰色",
};

const zhCN: Dict = {
  // Sidebar
  "nav.workspace": "工作区",
  "nav.presets": "预设模板",
  "nav.output": "输出",
  "nav.settings": "设置",
  "nav.localOnly": "本地处理 · 无云端、无登录",

  // Empty workbench
  "empty.dropToStart": "松开以开始",
  "empty.trust": "本地处理 · 不上传、不注册",
  "empty.title": "分享作品之前，先留下你的名字",
  "empty.body": "输入水印文字，再把图片拖进来。原始文件不会被改动，任何数据都不会离开这台设备。",
  "empty.browse": "浏览文件",
  "empty.preset": "选择模板",
  "empty.recent": "最近使用",
  "empty.clearRecent": "清除最近记录",
  "empty.reopenAll": "重新打开最近 {n} 个",

  // Workspace strip
  "workspace.images": "图片",
  "workspace.addMore": "新增",
  "workspace.add": "添加图片",
  "workspace.clear": "全部清除",
  "workspace.clearConfirm":
    "要把工作区里的所有图片移除吗？磁盘上的文件不会被动到。",
  "workspace.remove": "移除",

  // Preview
  "preview.selectImage": "选择一张图片以预览",
  "preview.unavailableTitle": "无法显示预览",
  "preview.unavailableBody":
    "这张本地图片无法在预览中显示。导出时仍会使用原始文件。",
  "preview.warmingEngine": "正在启动预览引擎…",
  "preview.preparing": "正在准备预览…",

  // Inspector
  "inspector.kicker": "水印",
  "inspector.title": "可见水印",
  "inspector.text": "文字",
  "inspector.textPlaceholder": "输入可见水印…",
  "inspector.textHint": "会同时应用到预览与导出。隐藏水印文字另行设置。",
  "inspector.style": "样式",
  "inspector.placement": "位置",
  "inspector.fontSize": "字号",
  "inspector.color": "颜色",
  "inspector.opacity": "不透明度",
  "inspector.rotation": "旋转",
  "inspector.position": "位置",
  "inspector.margin": "边距",

  // Image watermark
  "imageWm.title": "图片水印",
  "imageWm.enable": "启用图片水印",
  "imageWm.enableHint": "将 Logo 或签名图片合成到每张导出的图片上。",
  "imageWm.chooseLogo": "选择图片…",
  "imageWm.removeLogo": "移除",
  "imageWm.scale": "缩放",
  "imageWm.opacity": "不透明度",
  "imageWm.position": "位置",
  "imageWm.margin": "边距",
  "imageWm.noLogo": "尚未选择图片",
  "imageWm.logoLoaded": "已载入 Logo",

  // Hidden mark (LSB steganography)
  "hidden.title": "隐藏水印",
  "hidden.metaLsb": "LSB · 仅限 PNG",
  "hidden.about":
    "使用 LSB 隐写术将不可见的文字数据嵌入图片像素中。仅在无损格式（PNG）中保留。JPEG / 有损 WebP 会破坏嵌入数据。",
  "hidden.enable": "启用隐藏水印",
  "hidden.enableHint": "导出时将文字嵌入像素数据中。输出强制为 PNG。",
  "hidden.mode": "模式",
  "hidden.modeEmbed": "嵌入",
  "hidden.modeExtract": "提取",
  "hidden.text": "隐藏文字",
  "hidden.textPlaceholder": "需要隐藏写入的文字…",
  "hidden.textHint": "与可见水印文字完全独立。",
  "hidden.pngNotice":
    "隐藏水印需要无损编码。无论您的格式设置如何，输出都会保存为 PNG。",
  "hidden.extractChoose": "选择图片…",
  "hidden.extractButton": "提取",
  "hidden.extractResult": "提取到的文字",
  "hidden.extractEmpty": "在此图片中未找到隐藏消息。",
  "hidden.extractError": "提取失败：{error}",
  "hidden.capacity": "容量：约 {bytes} 个字符",

  // Action bar
  "action.image": "张图片",
  "action.images": "张图片",
  "action.clearSelection": "取消选择",
  "action.export": "导出",
  "action.exporting": "正在导出…",
  "action.exportComing": "在 Inspector 中启用隐藏水印以嵌入不可见文字",

  // Export flow
  "export.needImages": "请先载入至少一张图片再导出。",
  "export.needWatermark": "请先输入文字或启用图片水印。",
  "export.needFolder": "请先选择输出文件夹。",
  "export.summary": "{ok} / {total} 张成功",
  "export.progress": "{current} / {total}",
  "export.hiddenMarkNote":
    "隐藏水印已启用 — 输出将保存为 PNG 以保留 LSB 数据。",
  "export.successOne": "已写入 {path}",
  "export.failedOne": "失败",
  "export.openFolder": "打开文件夹",
  "export.runAgain": "再次导出",
  "export.clearResults": "清除结果",
  "export.error": "导出错误",

  // Presets
  "presets.kicker": "预设模板",
  "presets.title": "为水印准备的模板语言",
  "presets.body":
    "每个模板都会用你在本地输入的 Token,同时填入可见水印与隐藏水印。",
  "presets.howItWorksTitle": "预设模板如何运作",
  "presets.how1":
    "每个模板由「可见水印模板」与「隐藏水印模板」搭配建议的样式组成。",
  "presets.how2":
    "应用时,Token 值会填入模板,样式则复制到你的工作区。",
  "presets.how3":
    "应用后 Lumark 会自动切换到工作区,让你在图片上查看结果。",
  "presets.tokenValues": "Token 值",
  "presets.tokenHint": "保存在这台设备上",
  "presets.tokensExplainer": "只填你会用到的字段。可见文字所需的字段都填好后，就能应用模板。",
  "presets.apply": "应用",
  "presets.applied": "已应用",
  "presets.visible": "可见",
  "presets.hidden": "隐藏",
  "presets.previewAlt": "预览",

  // Save as preset
  "presets.saveTitle": "保存为模板",
  "presets.saveHint":
    "将当前的水印文字和样式保存为自定义模板，以便日后重复使用。",
  "presets.saveName": "模板名称",
  "presets.saveNamePlaceholder": "例：作品集标记",
  "presets.saveAction": "保存",
  "presets.saveSuccess": "模板已保存",

  // Toasts
  "toast.dismiss": "关闭",
  "toast.exportOne": "已将 {count} 张图片导出到 {folder}",
  "toast.exportMany": "已将 {count} 张图片导出到 {folder}",
  "toast.exportPartial": "{total} 张中导出 {ok} 张 — 详情见输出页面",
  "toast.exportFailed": "导出失败：{error}",
  "toast.showInFolder": "打开文件夹",
  "toast.loadSkippedOne": "无法打开 {name} — {reason}",
  "toast.loadSkippedMany":
    "有 {count} 个文件无法打开（例如 {first}） — 请检查文件列表",
  "presets.footer":
    "模板只填入文字 — 导出前请先在工作区确认结果。",
  "presets.cat.verification": "身份验证",
  "presets.cat.protection": "作品保护",
  "presets.cat.social": "社交媒体",
  "presets.cat.custom": "自定义",
  "presets.cat.verificationDesc":
    "用于身份验证、合约、开户和签证等流程。字号较大、不透明度高、居中。",
  "presets.cat.protectionDesc":
    "适合作品集与创作者使用的低调版权标示。",
  "presets.cat.socialDesc":
    "社交平台贴文常见的轻量账号标示。",
  "presets.cat.customDesc": "你自己保存的模板。",

  // Token field labels
  "token.purpose": "用途",
  "token.platform": "平台",
  "token.name": "姓名",
  "token.handle": "账号 / ID",
  "token.date": "日期",

  // Output
  "output.kicker": "输出",
  "output.title": "文件保存位置",
  "output.body":
    "设置 Lumark 如何保存加好水印的图片。可见水印会写成真实的本地文件,且不会覆盖原图。",
  "output.destination": "保存位置",
  "output.destinationHint": "选择本地文件夹。",
  "output.notSelected": "尚未选择",
  "output.choose": "选择",
  "output.format": "格式",
  "output.formatHint": "WebP 为无损格式,JPG 才会使用品质滑块。",
  "output.quality": "品质",
  "output.pngLossless": "PNG 始终无损。",
  "output.webpLossless": "v0.1 的 WebP 仅支持无损 — 品质固定。",
  "output.filename": "文件名",
  "output.filenameHint": "选择一个命名规则。Lumark 不会覆盖原文件。",
  "output.filenameExample": "示例",
  "output.prefix": "前缀",
  "output.suffix": "后缀",
  "output.metadata": "元数据",
  "output.metadataHint": "EXIF 保留计划在后续版本加入。",
  "output.exifLabel": "保留 EXIF",
  "output.exifHint": "即将推出 · v0.1 暂停。",
  "output.readyTitle": "已可导出",
  "output.readyEmpty":
    "请先在工作区载入图片,以查看将会导出的内容。",
  "output.readyQueued":
    "已准备 {count} {imageWord} · {format} · {filename}",
  "output.sizeEstimate": "预估每张约 {size}",
  "output.formatPng": "PNG",
  "output.formatJpg": "JPG",
  "output.formatWebp": "WebP",
  "output.formatPngNote": "无损",
  "output.formatJpgNote": "按品质",
  "output.formatWebpNote": "仅无损",
  "output.formatPdf": "PDF",
  "output.formatPdfNote": "单页",

  // Settings
  "settings.kicker": "偏好设置",
  "settings.title": "设置",
  "settings.body":
    "为日常桌面工作保留安静的默认值。所有数据都留在这台设备上。",
  "settings.appearance": "外观",
  "settings.appearanceHint":
    "跟随系统,或自选 Lumark 的固定主题。",
  "settings.themeSystem": "系统",
  "settings.themeLight": "浅色",
  "settings.themeDark": "深色",
  "settings.language": "语言",
  "settings.languageHint":
    "Lumark 界面语言,Token 字段的提示文字也会跟着切换。",
  "settings.langEn": "English",
  "settings.langJa": "日本語",
  "settings.langZhTw": "繁體中文",
  "settings.langZhCn": "简体中文",
  "settings.defaultFormat": "默认输出格式",
  "settings.defaultFormatHint":
    "应用至输出页。WebP 仍保持无损。",
  "settings.localFirst": "本地优先",
  "settings.localFirstHint":
    "Lumark 不会上传任何图片,也不需要账号。",
  "settings.fact1": "不上传云端",
  "settings.fact2": "无账号、无遥测",
  "settings.fact3":
    "仅保留路径与基本信息 — 内存中不存放图片 base64",
  "settings.experimental": "实验功能",
  "settings.experimentalHint":
    "提前展示,但会等到实现完成才开启。",
  "settings.invisibleLabel": "隐藏水印处理",
  "settings.invisibleHint": "LSB 隐写术将隐藏文字嵌入 PNG 像素中。",
  "settings.shortcuts": "键盘快捷键",
  "settings.shortcutsHint":
    "在输入框内输入时不会触发。使用您系统的主要修饰键。",
  "settings.shortcutOpen": "打开图片",
  "settings.shortcutExport": "导出",
  "settings.shortcutWorkspace": "前往工作区",
  "settings.shortcutPresets": "前往模板",
  "settings.shortcutOutput": "前往输出",
  "settings.shortcutSettings": "前往设置",
  "settings.reset": "重置偏好",
  "settings.resetHint":
    "清除主题、语言、输出文件夹、水印设置、Token 及最近文件。无法撤销。",
  "settings.resetAction": "恢复默认值",
  "settings.resetConfirm":
    "确定要将 Lumark 所有偏好重置为默认值吗?输出文件夹、主题、语言、水印设置、Token、最近文件都会被清除。此操作无法撤销。",
  "settings.aboutTagline": "本地桌面水印工作室",
  "settings.aboutBy": "{author} 制作",

  // Workspace strip — collapse / expand
  "workspace.collapse": "收起",
  "workspace.expand": "展开",

  // Visible inspector — palette + stroke + custom position
  "inspector.palette": "快速色板",
  "inspector.stroke": "描边",
  "inspector.strokeOn": "启用",
  "inspector.strokeOff": "停用",
  "inspector.strokeHint":
    "在文字外围添加描边。将宽度设为 0 即可关闭。",
  "inspector.strokeWidth": "描边宽度",
  "inspector.strokeColor": "描边颜色",
  "inspector.strokeOpacity": "描边透明度",
  "inspector.positionCustom": "自由位置",
  "inspector.positionCustomHint":
    "水印跟随拖动位置移动。点击任一格可回到预设位置。",
  "inspector.marginIgnoredCustom":
    "自由位置不会应用边距。",
  "preview.dragHint": "拖动以移动水印",

  // Per-image overrides
  "inspector.global": "全局",
  "inspector.perImage": "单张设定",
  "inspector.perImageHint": "变更仅应用于此图片",

  // Profiles
  "profile.save": "保存配置文件",
  "profile.load": "加载配置文件",
  "profile.saved": "配置文件已保存",
  "profile.loaded": "配置文件已加载",
  "profile.saveError": "无法保存配置文件：{error}",
  "profile.loadError": "无法加载配置文件：{error}",

  // Tile/repeat
  "inspector.tile": "平铺 / 重复",
  "inspector.tileEnable": "在整张图片上重复",
  "inspector.tileHint":
    "将文字以网格方式印满整张图片。这是最强的防截图模式。",
  "inspector.tileSpacing": "间距",
  "inspector.tileIgnoresPlacement":
    "平铺模式会填满整张图片。位置和边距会被忽略。",

  "settings.cache": "缓存",
  "settings.cacheHint":
    "Lumark 在本地缓存缩略图和预览以加速显示。",
  "settings.cacheSize": "{count} 个文件 · {size}",
  "settings.cacheEmpty": "缓存为空",
  "settings.cacheOpen": "打开文件夹",
  "settings.cacheClear": "清除缓存",
  "settings.cacheClearConfirm":
    "要删除所有缓存的缩略图和预览吗？加载图片时会重新生成。",
  "settings.cacheCleared": "已从缓存清除 {size}",
  "settings.licenses": "开源许可",
  "settings.licensesHint":
    "Lumark 依照 SIL Open Font License v1.1 条款内嵌 Inter、Noto Sans TC，以及两个取自 Noto Sans 的补充字体。",
  "settings.licensesShow": "显示许可证",
  "settings.licensesHide": "隐藏许可证",
  "empty.dragHintFolder": "…或者直接把图片或文件夹拖到窗口任何位置",

  // First run, looks, automatic ink, imports
  "empty.markLabel": "水印文字",
  "empty.markHint": "每张图片会自动选用浅色或深色文字，细节之后都能再调整。",
  "empty.samples": "水印在示例图片上的效果",
  "empty.sample.bright": "明亮示例：雪景",
  "empty.sample.dark": "昏暗示例：夜晚的小镇",
  "empty.sample.busy": "繁杂示例：枝叶与花瓣",
  "import.progress": "正在打开 {current} / {total}",
  "looks.title": "风格",
  "looks.hint": "一次设置大小、颜色与位置。示例中的水印经过放大。",
  "looks.sampleText": "© 你的名字",
  "looks.signature": "签名",
  "looks.quiet": "低调",
  "looks.center": "居中",
  "looks.pattern": "满铺",
  "looks.stamp": "红色印章",
  "inspector.autoInk": "自动选择深浅",
  "inspector.autoInkHint": "为每张图片选用最清楚的文字颜色，必要时才加上柔和边缘。",
  "inspector.pickScreen": "从屏幕取色",
  "inspector.pickCanvas": "从图片取色",
  "preview.moveHint": "可用方向键移动水印。",
  "preview.cutOff": "水印有一部分超出图片",
  "export.fillToken": "请先把水印文字中的 {token} 换成实际内容。",
  "export.cannotDraw": "字体缺少这些字符：{characters}。请删除或改用其他文字。",
  "toast.loadNothing": "没有找到 PNG、JPG 或 WebP 图片。",
  "toast.loadFailed": "无法打开图片：{error}",
  "imageWm.loadFailed": "无法打开标志图片 {name}",
  "presets.fillIn": "请填写：{field}",
  "presets.delete": "删除模板",
  "presets.deleteConfirm": "要删除模板“{name}”吗？",
  "export.unmarkedImage": "{name} 还没有水印。请加上文字，或不要导出这张。",
  "export.badFilename": "文件名不能包含 / \\ : * ? \" < > |",
  "error.unsupported": "无法作为 PNG、JPG 或 WebP 图片读取。",
  "error.unreadable": "无法读取文件，可能已损坏、移动或删除。",
  "error.write": "无法保存文件。请确认剩余空间，以及文件夹是否可以写入。",
  "error.folder": "无法打开输出文件夹，请重新选择。",
  "error.logo": "无法打开 Logo，请重新选择。",
  "error.noMark": "这张图片没有水印。",
  "error.textTooLarge": "以这个大小来说文字太长了。请缩短文字或调小字号。",
  "token.eg": "例如：{example}",
  "token.purpose.example": "身份验证",
  "token.platform.example": "闲鱼",
  "token.name.example": "李小明",
  "token.handle.example": "@xiaoming",
  "token.date.example": "2026-12-24",
  "preset.id-verification": "身份验证",
  "preset.id-verification.text": "仅供 {purpose} 使用\n{date}",
  "preset.platform-only": "限定平台",
  "preset.platform-only.text": "仅限 {platform} 平台使用\n{name} · {date}",
  "preset.contract-review": "合同审阅",
  "preset.contract-review.text": "合同审阅用 — 禁止转载\n{name} · {date}",
  "preset.portfolio": "作品集",
  "preset.portfolio.text": "© {name}",
  "preset.no-reuse": "禁止转载",
  "preset.no-reuse.text": "禁止转载 {handle}",
  "preset.social-post": "社交媒体",
  "preset.social-post.text": "{handle}",
  "preset.bank-account": "银行开户",
  "preset.bank-account.text": "仅供 {purpose} 开户使用\n{name} · {date}",
  "preset.visa-application": "签证申请",
  "preset.visa-application.text": "仅供 {purpose} 签证申请使用\n{name} · {date}",
  "position.top-left": "左上",
  "position.top-center": "上方居中",
  "position.top-right": "右上",
  "position.center-left": "左侧居中",
  "position.center": "正中央",
  "position.center-right": "右侧居中",
  "position.bottom-left": "左下",
  "position.bottom-center": "下方居中",
  "position.bottom-right": "右下",
  "color.black": "黑色",
  "color.charcoal": "炭灰",
  "color.slate": "石板灰",
  "color.stone": "岩灰",
  "color.softGray": "浅灰",
  "color.white": "白色",
  "color.red": "红色",
  "color.orange": "橙色",
  "color.amber": "琥珀色",
  "color.green": "绿色",
  "color.teal": "蓝绿色",
  "color.blue": "蓝色",
  "color.indigo": "靛蓝",
  "color.violet": "紫色",
  "color.pink": "粉红色",
  "color.rose": "玫瑰色",
};

export const dictionaries: Record<LanguageCode, Dict> = {
  en,
  ja,
  "zh-TW": zhTW,
  "zh-CN": zhCN,
};

/**
 * Translate a key for the given language. Falls back to English, then to the
 * key itself so a missing entry is visible without breaking the UI.
 */
export function translate(
  language: LanguageCode,
  key: string,
  vars?: Record<string, string | number>
): string {
  const raw =
    dictionaries[language]?.[key] ?? dictionaries.en[key] ?? key;
  if (!vars) return raw;
  return raw.replace(/\{(\w+)\}/g, (m, name) =>
    name in vars ? String(vars[name]) : m
  );
}

/**
 * React hook returning a stable `t(key, vars?)` function tied to the active
 * language. Components re-render when the user switches language.
 */
export function useT() {
  const language = useLumarkStore((s) => s.settings.language);
  return (key: string, vars?: Record<string, string | number>) =>
    translate(language, key, vars);
}
