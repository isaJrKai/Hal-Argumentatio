# Mobile results

Target widths: 320, 360, 390, 430px; tablet 768 and 1024px; desktop 1280 and 1440px.

- Phone has five primary bottom-navigation destinations: Home, Find, Engage, Build and Deliver. More opens the six-workspace drawer, including Operate.
- The workspace section strip remains visible and horizontally scrollable on phones, so secondary tools such as Territory map, Sales pipeline and HAL assistant remain reachable without reopening a long tool drawer.
- Tablet rail collapses to a 72px icon rail; desktop rail expands to 248px.
- Mobile inputs use 16px text; bottom-navigation space is reserved in the scrollable main area.
- Playwright passed the 320/360/390/430px phone matrix, the territory map surface checks and the wider tablet/desktop screenshot matrix. No page-level horizontal overflow was reported.
- Real Android/iOS virtual keyboards are outside this desktop Chromium test matrix.

Verified by GitHub Actions run 48641277158 on commit 86939e78f565047165194a5b71ff8adcffe27908.