# Mobile results

Target widths: 320, 360, 390, 430px; tablet 768 and 1024px; desktop 1280 and 1440px.

- Phone has five primary bottom-navigation destinations: Home, Find, Engage, Build and Deliver. More opens the six-workspace drawer, including Operate.
- The workspace section strip remains visible and horizontally scrollable on phones, so secondary tools such as Territory map, Sales pipeline and HAL assistant remain reachable without reopening a long tool drawer.
- Tablet rail collapses to a 72px icon rail; desktop rail expands to 248px.
- Mobile inputs use 16px text; bottom-navigation space is reserved in the scrollable main area.
- Playwright checks phone widths 320/360/390/430, tablet widths 768/1024 and desktop widths 1280/1440. CI captures screenshots and checks page-level horizontal overflow.
- Browser results are pending the current CI run. Real device keyboards are outside this desktop Chromium test matrix.
