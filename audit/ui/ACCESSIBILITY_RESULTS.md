# Accessibility results

- Focus-visible styling, keyboard navigation and reduced-motion handling are consolidated into the main stylesheet and shared workspace shell.
- The completed CI axe scan covered Home, Find, Engage, Build, Deliver and Operate using WCAG 2.0/2.1 A and AA tags. **All six scans passed with zero critical or serious violations.**
- The 640 CSS-pixel reflow check passed as a 200%-zoom-equivalent layout viewport for a 1280 CSS-pixel display, including keyboard Tab focus and horizontal-overflow assertions. This is not a native browser zoom command.
- Mobile drawer retains dialog semantics, focus trapping, Escape handling and focus restoration. Disabled action labels remain readable rather than relying on opacity to signal state.
- Actual Android/iOS virtual-keyboard behavior and full authenticated tenant-isolation browser coverage are not claimed by these checks.

Verified by GitHub Actions run 48641277158 on commit 86939e78f565047165194a5b71ff8adcffe27908.