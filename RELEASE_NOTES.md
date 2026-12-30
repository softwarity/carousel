# Release Notes

## NEXT RELEASE

---

## 1.0.1

### Security
- **Published without a stored token** - the package now reaches npm through trusted publishing: npm accepts it only from this repository's release job, once approved, with its provenance. Nothing changes in how it is used.

---

## 1.0.0

### Features

- **Material Design 3 carousel**: the six M3 layouts — multi-browse, uncontained, uncontained multi-aspect ratio, hero, center-aligned hero and full-screen.
- **Same arrangement as Android**: large, medium and small items, and their shifts at both ends, ported from the Compose Material 3 carousel.
- **Parallax and snapping**: items mask their content as they shrink and snap to the layout; hero and full-screen advance one item at a time.
- **Accessible**: named items with their position, arrows between items, up and down to leave, reduced motion respected.
- **Themeable**: `mat.theme()` by default, `carousel.overrides()` and `--carousel-*` tokens.
