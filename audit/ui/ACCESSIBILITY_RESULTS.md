# Accessibility results

- Focus-visible styling and reduced-motion handling are consolidated into the main stylesheet.
- Navigation entries expose accessible labels, titles and `aria-current`.
- Mobile drawer retains dialog semantics, focus trapping, Escape handling and focus restoration.
- Mobile exposes five primary destinations (Home, Find, Engage, Build and Deliver), with Operate and additional tools in More.
- CI runs axe scans for the six primary workspace routes against WCAG 2.0/2.1 A and AA tags; critical and serious violations fail the workflow. Results are pending the current CI run.
- CI includes a 640 CSS-pixel reflow check as a 200%-zoom-equivalent layout viewport for a 1280 CSS-pixel display, plus keyboard Tab focus and horizontal-overflow assertions. This is not a native browser zoom command.
- Actual Android/iOS virtual-keyboard behavior and full authenticated tenant-isolation browser coverage are not claimed by these checks.
