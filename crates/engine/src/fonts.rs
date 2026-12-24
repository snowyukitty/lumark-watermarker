//! Font loader for the visible watermark engine.
//!
//! Every font Lumark needs is embedded at compile time, so native
//! export and the WASM preview draw from the same bytes:
//!
//! - **Inter Variable** for Latin, Greek and Cyrillic. The engine sets
//!   the `wght` axis to [`LATIN_WEIGHT`], which gives real semi-bold
//!   outlines instead of a thickened Regular.
//! - **Noto Sans TC** for CJK text.
//! - **Lumark Supplement JP / SC**, two small fonts that hold only the
//!   Japanese and Simplified Chinese characters Noto Sans TC lacks (see
//!   `scripts/build-cjk-supplement.py`).
//!
//! **Inter Bold** remains an optional runtime drop-in at
//! `src-tauri/resources/fonts/`. Native commands read it directly and
//! the webview asks native for the same validated bytes once at startup.
//!
//! [`Fonts::typeface_for`] picks the fonts for one text. It refuses text
//! containing a character no font can draw, because an empty box baked
//! into somebody's pictures is worse than an error message.

use ab_glyph::{Font, FontVec, GlyphId, VariableFont};

const INTER_BYTES: &[u8] = include_bytes!("../../../public/fonts/Inter-VariableFont_opsz,wght.ttf");

const NOTO_SANS_TC_BYTES: &[u8] =
    include_bytes!("../../../src-tauri/resources/fonts/NotoSansTC-Regular.otf");

const SUPPLEMENT_JP_BYTES: &[u8] =
    include_bytes!("../../../src-tauri/resources/fonts/LumarkSupplementJP-Regular.otf");

const SUPPLEMENT_SC_BYTES: &[u8] =
    include_bytes!("../../../src-tauri/resources/fonts/LumarkSupplementSC-Regular.otf");

/// Weight of Latin marks on Inter's `wght` axis (100 to 900). Semi-bold
/// holds up at small sizes and low opacity without looking heavy.
pub const LATIN_WEIGHT: f32 = 600.0;

/// Filenames Lumark will try for the optional Latin Bold font,
/// in order. Drop any of these into `src-tauri/resources/fonts/`
/// to draw Latin marks in Bold instead of the built-in semi-bold.
#[cfg(not(target_arch = "wasm32"))]
const LATIN_BOLD_FILENAMES: &[&str] = &["Inter-Bold.ttf", "Inter-Bold.otf", "InterBold.ttf"];

#[cfg(not(target_arch = "wasm32"))]
fn candidate_font_dirs() -> Vec<std::path::PathBuf> {
    use std::path::PathBuf;
    let mut out: Vec<PathBuf> = vec![
        PathBuf::from("resources/fonts"),
        PathBuf::from("src-tauri/resources/fonts"),
        PathBuf::from("../resources/fonts"),
        PathBuf::from("../src-tauri/resources/fonts"),
    ];

    if let Ok(cwd) = std::env::current_dir() {
        out.push(cwd.join("resources/fonts"));
        out.push(cwd.join("src-tauri/resources/fonts"));
    }

    if let Ok(exe) = std::env::current_exe() {
        if let Some(parent) = exe.parent() {
            out.push(parent.join("resources/fonts"));
            out.push(parent.join("../Resources/fonts")); // macOS bundle layout
        }
    }

    out
}

/// Walk every candidate font directory, try each filename in order,
/// return the first successfully-parsed font bytes. Native only.
#[cfg(not(target_arch = "wasm32"))]
pub fn load_optional_latin_bold_bytes() -> Option<Vec<u8>> {
    for dir in candidate_font_dirs() {
        for name in LATIN_BOLD_FILENAMES {
            let path = dir.join(name);
            if !path.exists() {
                continue;
            }
            if let Ok(bytes) = std::fs::read(&path) {
                if FontVec::try_from_vec(bytes.clone()).is_ok() {
                    return Some(bytes);
                }
            }
        }
    }
    None
}

#[cfg(target_arch = "wasm32")]
pub fn load_optional_latin_bold_bytes() -> Option<Vec<u8>> {
    // No fs access in the browser. The Tauri frontend can pass the
    // same native-loaded bytes into WASM via `set_latin_bold_font`.
    None
}

fn try_load_optional_latin_bold() -> Option<FontVec> {
    load_optional_latin_bold_bytes().and_then(|bytes| FontVec::try_from_vec(bytes).ok())
}

/// All fonts the renderer can draw from.
pub struct Fonts {
    /// Inter Variable at [`LATIN_WEIGHT`].
    pub latin: FontVec,
    /// Inter Bold static, an optional drop-in. Native loads this from
    /// disk; WASM receives the same validated bytes from Tauri during
    /// engine bootstrap when available.
    pub latin_bold: Option<FontVec>,
    /// Noto Sans TC followed by the JP and SC supplements. All of them
    /// share one design and one set of vertical metrics.
    pub cjk: Vec<FontVec>,
}

/// The fonts chosen for one text, in the order they are tried.
pub struct Typeface<'a> {
    faces: Vec<&'a FontVec>,
    /// Thicken the glyphs, because this typeface has no heavier weight.
    pub embolden: bool,
}

impl<'a> Typeface<'a> {
    /// The font that sets line metrics.
    pub fn primary(&self) -> &'a FontVec {
        self.faces[0]
    }

    /// First font that can draw `c`.
    pub fn glyph(&self, c: char) -> Option<(&'a FontVec, GlyphId)> {
        self.faces.iter().find_map(|font| {
            let id = font.glyph_id(c);
            (id.0 != 0).then_some((*font, id))
        })
    }
}

/// Characters that take no space and need no glyph: control characters
/// and the invisible joiners and variation selectors that emoji
/// keyboards append to symbols such as a heart.
pub fn is_ignorable(c: char) -> bool {
    c.is_control()
        || matches!(c, '\u{200B}'..='\u{200F}' | '\u{2060}' | '\u{FE00}'..='\u{FE0F}' | '\u{FEFF}')
}

impl Fonts {
    /// Parse the embedded fonts and the optional Inter Bold drop-in.
    pub fn load() -> Result<Self, String> {
        let parse = |bytes: &[u8], name: &str| {
            FontVec::try_from_vec(bytes.to_vec())
                .map_err(|e| format!("Bundled {name} font is invalid: {e}"))
        };
        let mut latin = parse(INTER_BYTES, "Inter")?;
        latin.set_variation(b"wght", LATIN_WEIGHT);

        Ok(Self {
            latin,
            latin_bold: try_load_optional_latin_bold(),
            cjk: vec![
                parse(NOTO_SANS_TC_BYTES, "Noto Sans TC")?,
                parse(SUPPLEMENT_JP_BYTES, "Japanese supplement")?,
                parse(SUPPLEMENT_SC_BYTES, "Simplified Chinese supplement")?,
            ],
        })
    }

    /// Choose the fonts for `text`: Inter when it can draw all of it,
    /// otherwise the CJK family with Inter as the last resort.
    ///
    /// Fails with the list of characters when some have no glyph in any
    /// font. The message starts with [`MISSING_GLYPHS`] so the UI can
    /// recognise it.
    pub fn typeface_for(&self, text: &str) -> Result<Typeface<'_>, String> {
        let latin = self.latin_bold.as_ref().unwrap_or(&self.latin);
        let latin_only = Typeface {
            faces: vec![latin],
            embolden: false,
        };
        if missing_from(&latin_only, text).is_empty() {
            return Ok(latin_only);
        }

        let cjk = Typeface {
            faces: self.cjk.iter().chain([latin]).collect(),
            embolden: true,
        };
        let missing = missing_from(&cjk, text);
        if missing.is_empty() {
            Ok(cjk)
        } else {
            Err(format!("{MISSING_GLYPHS} {missing}"))
        }
    }

    /// The characters of `text` that no bundled font can draw, without
    /// repeats. Empty when the text is safe to export.
    pub fn undrawable(&self, text: &str) -> String {
        match self.typeface_for(text) {
            Ok(_) => String::new(),
            Err(e) => e[MISSING_GLYPHS.len()..].trim_start().to_string(),
        }
    }
}

/// Start of the error [`Fonts::typeface_for`] returns.
pub const MISSING_GLYPHS: &str = "No bundled font can draw these characters:";

fn missing_from(typeface: &Typeface, text: &str) -> String {
    let mut missing = String::new();
    for c in text.chars() {
        if !is_ignorable(c) && typeface.glyph(c).is_none() && !missing.contains(c) {
            missing.push(c);
        }
    }
    missing
}

#[cfg(test)]
mod tests {
    use super::*;

    fn uses_latin(fonts: &Fonts, text: &str) -> bool {
        std::ptr::eq(fonts.typeface_for(text).unwrap().primary(), &fonts.latin)
    }

    #[test]
    fn latin_text_uses_inter_and_cjk_text_uses_noto() {
        let mut fonts = Fonts::load().expect("embedded fonts must load");
        fonts.latin_bold = None;
        for text in ["Hello world 2026", "© Lumark · draft", "Studio — 2026 ♡", "Привет"] {
            assert!(uses_latin(&fonts, text), "{text}");
        }
        for text in ["僅供 ID 驗證使用", "プレビュー", "身份验证"] {
            assert!(!uses_latin(&fonts, text), "{text}");
        }
    }

    #[test]
    fn everyday_japanese_and_simplified_chinese_have_glyphs() {
        // These lines used to export as empty boxes: Noto Sans TC has no
        // glyph for 断, 絵, 図, 仅, 验, 证, 转 or 载.
        let fonts = Fonts::load().unwrap();
        for text in [
            "無断転載禁止",
            "無断使用・AI学習禁止 絵師：楽",
            "禁止转载，仅供验证使用",
            "图片版权归设计师所有",
            "僅供身分驗證使用",
            "© 雪 ♡️ Studio",
        ] {
            assert_eq!(fonts.undrawable(text), "", "{text}");
        }
    }

    #[test]
    fn text_no_font_can_draw_is_refused_and_named() {
        let fonts = Fonts::load().unwrap();
        let err = fonts.typeface_for("© 雪 😀한😀").err().unwrap();
        assert!(err.starts_with(MISSING_GLYPHS), "{err}");
        assert_eq!(fonts.undrawable("© 雪 😀한😀"), "😀한");
    }

    #[test]
    fn optional_inter_bold_replaces_the_built_in_weight() {
        let mut fonts = Fonts::load().unwrap();
        fonts.latin_bold = Some(FontVec::try_from_vec(INTER_BYTES.to_vec()).unwrap());
        let bold = fonts.latin_bold.as_ref().unwrap();
        assert!(std::ptr::eq(fonts.typeface_for("Hello").unwrap().primary(), bold));
    }

    #[test]
    fn optional_latin_bold_bytes_are_absent_or_valid_font() {
        if let Some(bytes) = load_optional_latin_bold_bytes() {
            FontVec::try_from_vec(bytes).expect("optional Inter Bold bytes must parse");
        }
    }
}
