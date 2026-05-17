//! Font loader for the visible watermark engine.
//!
//! Strategy:
//! - Inter (Latin / variable) is **embedded at compile time** from the
//!   frontend `public/fonts/` directory so the build is self-contained.
//! - Noto Sans TC (CJK) is **optional at runtime**. The engine looks for
//!   it under a few well-known paths relative to the executable / project.
//!   When it is missing, exporting Latin text still works; exporting any
//!   non-ASCII text returns a clear error to the caller (no fake glyphs,
//!   no tofu boxes pretending to be Chinese).
//!
//! Why `ab_glyph` instead of `rusttype`:
//! - imageproc has migrated to ab_glyph; rusttype is unmaintained.
//! - ab_glyph supports OpenType + CJK glyph indexing cleanly.

use ab_glyph::FontVec;
use std::path::PathBuf;

/// Inter regular (Latin). Always available because the file ships in the
/// repo at `public/fonts/Inter-VariableFont_opsz,wght.ttf`.
///
/// `include_bytes!` resolves the path at *compile time* relative to this
/// source file; the variable font also covers the basic Latin Extended,
/// punctuation, and most symbols Lumark presets use.
const INTER_BYTES: &[u8] =
    include_bytes!("../../../public/fonts/Inter-VariableFont_opsz,wght.ttf");

/// Filenames Lumark will try for the optional CJK font, in order.
const CJK_FONT_FILENAMES: &[&str] = &[
    "NotoSansTC-Regular.otf",
    "NotoSansTC-Regular.ttf",
    "NotoSansCJKtc-Regular.otf",
];

/// Resolve the font directory. `cargo test` runs from `src-tauri/`, while
/// the Tauri-bundled app may run from somewhere else entirely. The
/// runtime caller (`load_fonts`) walks each of these in order.
fn candidate_font_dirs() -> Vec<PathBuf> {
    let mut out: Vec<PathBuf> = vec![
        PathBuf::from("resources/fonts"),
        PathBuf::from("src-tauri/resources/fonts"),
        PathBuf::from("../resources/fonts"),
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

/// A pair of fonts available to the renderer.
pub struct Fonts {
    /// Inter — always present.
    pub latin: FontVec,
    /// Optional CJK font. `None` means the user has not bundled one yet.
    pub cjk: Option<FontVec>,
    /// If the CJK font *was* attempted but failed (file present but
    /// couldn't be parsed), this carries the reason so the export command
    /// can return an honest error.
    pub cjk_error: Option<String>,
}

impl Fonts {
    /// Load fonts on demand. Inter is always returned. CJK is best-effort.
    pub fn load() -> Result<Self, String> {
        let latin = FontVec::try_from_vec(INTER_BYTES.to_vec())
            .map_err(|e| format!("Bundled Inter font is invalid: {e}"))?;

        let mut cjk: Option<FontVec> = None;
        let mut cjk_error: Option<String> = None;
        'search: for dir in candidate_font_dirs() {
            for name in CJK_FONT_FILENAMES {
                let path = dir.join(name);
                if !path.exists() {
                    continue;
                }
                match std::fs::read(&path) {
                    Ok(bytes) => match FontVec::try_from_vec(bytes) {
                        Ok(font) => {
                            cjk = Some(font);
                            break 'search;
                        }
                        Err(e) => {
                            cjk_error = Some(format!(
                                "Found '{}' but it could not be parsed: {}",
                                path.display(),
                                e
                            ));
                            break 'search;
                        }
                    },
                    Err(e) => {
                        cjk_error = Some(format!(
                            "Failed to read '{}': {}",
                            path.display(),
                            e
                        ));
                        break 'search;
                    }
                }
            }
        }

        Ok(Self { latin, cjk, cjk_error })
    }

    /// Returns true if `text` contains any character that requires a
    /// CJK-aware font. Anything outside the basic Latin/punctuation range
    /// is considered "CJK-or-other" — this is intentionally generous; the
    /// failure mode (returning an error) is safer than silent tofu.
    pub fn text_needs_cjk(text: &str) -> bool {
        text.chars().any(|c| (c as u32) > 0x024F && !c.is_ascii_whitespace())
    }

    /// Pick the best font for the given text. Returns an error if CJK is
    /// needed but not available — callers must surface this to the user.
    pub fn font_for<'a>(&'a self, text: &str) -> Result<&'a FontVec, String> {
        if Self::text_needs_cjk(text) {
            self.cjk.as_ref().ok_or_else(|| {
                let detail = self
                    .cjk_error
                    .clone()
                    .unwrap_or_else(|| "no font file found in resources/fonts".to_string());
                format!(
                    "This watermark needs a CJK font. Place NotoSansTC-Regular.otf in src-tauri/resources/fonts/ \
                     and restart. Details: {detail}"
                )
            })
        } else {
            Ok(&self.latin)
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn inter_loads() {
        let fonts = Fonts::load().expect("inter must load");
        // Inter must always succeed.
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
            cjk: None,
            cjk_error: None,
        };
        assert!(fonts.font_for("Hello").is_ok());
    }

    #[test]
    fn cjk_without_font_errors_cleanly() {
        let fonts = Fonts {
            latin: FontVec::try_from_vec(INTER_BYTES.to_vec()).unwrap(),
            cjk: None,
            cjk_error: Some("test missing".to_string()),
        };
        let err = fonts.font_for("僅供使用").unwrap_err();
        assert!(err.contains("NotoSansTC"));
        assert!(err.contains("test missing"));
    }
}
