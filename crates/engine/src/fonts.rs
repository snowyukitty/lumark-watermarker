//! Font loader for the visible watermark engine.
//!
//! Strategy:
//! - **Inter Variable** (Latin) is embedded at compile time.
//!   Always present.
//! - **Noto Sans TC** (CJK) is embedded at compile time too —
//!   the project bundles it under SIL OFL 1.1 (B.6). Always
//!   present.
//! - **Inter Bold** (true-bold static) is an optional runtime
//!   drop-in at `src-tauri/resources/fonts/`. Native commands
//!   read it directly. The webview asks native for the same
//!   validated bytes once at startup and injects them into the
//!   WASM font cache, so preview and export use the same bold
//!   path when the drop-in exists. When absent, both fall back
//!   to synthetic bold via `engine::visible::render_bold_text_buffer`.
//!
//! Why this matters: `ab_glyph` cannot set the `wght` axis on a
//! variable font, so the embedded Inter Variable always renders
//! as Regular regardless of what we want. The only paths to a
//! real bold glyph outline are (a) ship a static bold file or
//! (b) swap to a font library that supports variation axes.
//! (a) is cheaper for native; (b) is out of scope.

use ab_glyph::FontVec;

const INTER_BYTES: &[u8] = include_bytes!("../../../public/fonts/Inter-VariableFont_opsz,wght.ttf");

const NOTO_SANS_TC_BYTES: &[u8] =
    include_bytes!("../../../src-tauri/resources/fonts/NotoSansTC-Regular.otf");

/// Filenames Lumark will try for the optional Latin Bold font,
/// in order. Drop any of these into `src-tauri/resources/fonts/`
/// to upgrade both native export and WASM preview from synthetic-
/// bold to true-bold rendering.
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
    /// Inter Variable, always present (compile-time embed).
    /// ab_glyph renders this at the file's default wght axis
    /// (= regular).
    pub latin: FontVec,
    /// Inter Bold static — optional drop-in. Native loads this from
    /// disk; WASM receives the same validated bytes from Tauri during
    /// engine bootstrap when available.
    pub latin_bold: Option<FontVec>,
    /// Noto Sans TC — always present (compile-time embed since
    /// B.6 bundled it under SIL OFL).
    pub cjk: Option<FontVec>,
    /// Reserved for parse-error reporting on optional fonts
    /// that exist on disk but are unreadable. Embedded fonts
    /// either parse or panic at init.
    pub cjk_error: Option<String>,
}

impl Fonts {
    /// Load fonts on demand. Inter Variable + Noto Sans TC are
    /// always returned (embedded). Inter Bold is a best-effort
    /// drop-in; WASM callers can set it after load through the
    /// wrapper crate.
    pub fn load() -> Result<Self, String> {
        let latin = FontVec::try_from_vec(INTER_BYTES.to_vec())
            .map_err(|e| format!("Bundled Inter font is invalid: {e}"))?;

        let cjk = FontVec::try_from_vec(NOTO_SANS_TC_BYTES.to_vec()).ok();
        let cjk_error = if cjk.is_none() {
            Some("Bundled NotoSansTC failed to parse — please report".to_string())
        } else {
            None
        };

        let latin_bold = try_load_optional_latin_bold();

        Ok(Self {
            latin,
            latin_bold,
            cjk,
            cjk_error,
        })
    }

    /// Returns true if `text` contains any character that
    /// requires a CJK-aware font.
    pub fn text_needs_cjk(text: &str) -> bool {
        text.chars()
            .any(|c| (c as u32) > 0x024F && !c.is_ascii_whitespace())
    }

    /// Pick the best **regular** font for the given text.
    /// Returns an error if CJK is needed but no CJK font is
    /// available (which is now an unexpected condition since
    /// NotoSansTC is embedded — surfaces a parse-error route
    /// only).
    pub fn font_for<'a>(&'a self, text: &str) -> Result<&'a FontVec, String> {
        if Self::text_needs_cjk(text) {
            self.cjk.as_ref().ok_or_else(|| {
                let detail = self
                    .cjk_error
                    .clone()
                    .unwrap_or_else(|| "no font file found".to_string());
                format!(
                    "This watermark needs a CJK font. Place NotoSansTC-Regular.otf in src-tauri/resources/fonts/ \
                     and restart. Details: {detail}"
                )
            })
        } else {
            Ok(&self.latin)
        }
    }

    /// Pick the best **bold** font for the given text. `None`
    /// means no real bold is available — caller should
    /// synthesize bold from the regular font (see
    /// `engine::visible::render`).
    ///
    /// CJK bold is not yet wired (would need
    /// `NotoSansTC-Bold.otf`); CJK text always falls back to
    /// synthetic bold over CJK regular.
    pub fn bold_font_for<'a>(&'a self, text: &str) -> Option<&'a FontVec> {
        if Self::text_needs_cjk(text) {
            None
        } else {
            self.latin_bold.as_ref()
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn inter_loads() {
        let fonts = Fonts::load().expect("inter must load");
        let _ = &fonts.latin;
    }

    #[test]
    fn detects_cjk_text() {
        assert!(!Fonts::text_needs_cjk("Hello world 2026"));
        assert!(!Fonts::text_needs_cjk("© Lumark · draft"));
        assert!(Fonts::text_needs_cjk("僅供 ID 驗證使用"));
        assert!(Fonts::text_needs_cjk("プレビュー"));
        assert!(Fonts::text_needs_cjk("身份验证"));
    }

    #[test]
    fn ascii_uses_latin_even_without_cjk() {
        let fonts = Fonts {
            latin: FontVec::try_from_vec(INTER_BYTES.to_vec()).unwrap(),
            latin_bold: None,
            cjk: None,
            cjk_error: None,
        };
        assert!(fonts.font_for("Hello").is_ok());
    }

    #[test]
    fn cjk_without_font_errors_cleanly() {
        let fonts = Fonts {
            latin: FontVec::try_from_vec(INTER_BYTES.to_vec()).unwrap(),
            latin_bold: None,
            cjk: None,
            cjk_error: Some("test missing".to_string()),
        };
        let err = fonts.font_for("僅供使用").unwrap_err();
        assert!(err.contains("NotoSansTC"));
        assert!(err.contains("test missing"));
    }

    #[test]
    fn bold_font_for_ascii_when_no_bold_bundled_returns_none() {
        let fonts = Fonts {
            latin: FontVec::try_from_vec(INTER_BYTES.to_vec()).unwrap(),
            latin_bold: None,
            cjk: None,
            cjk_error: None,
        };
        assert!(fonts.bold_font_for("Hello").is_none());
    }

    #[test]
    fn optional_latin_bold_bytes_are_absent_or_valid_font() {
        if let Some(bytes) = load_optional_latin_bold_bytes() {
            FontVec::try_from_vec(bytes).expect("optional Inter Bold bytes must parse");
        }
    }

    #[test]
    fn bold_font_for_cjk_is_always_none_today() {
        let fonts = Fonts {
            latin: FontVec::try_from_vec(INTER_BYTES.to_vec()).unwrap(),
            latin_bold: Some(FontVec::try_from_vec(INTER_BYTES.to_vec()).unwrap()),
            cjk: None,
            cjk_error: None,
        };
        // Even with a Latin bold file present, CJK text doesn't
        // get a bold font — synthetic bold over CJK regular is
        // the documented behaviour until NotoSansTC-Bold support
        // lands.
        assert!(fonts.bold_font_for("僅供").is_none());
    }
}
