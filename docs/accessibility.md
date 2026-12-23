# Accessibility

Target: WCAG 2.2 AA. Checked for 0.10.0, 2026-12-22, in Chromium.

- **Automated:** axe-core finds no problems in the form, while editing, or with every result section open, at desktop width in light and phone width in dark, both alone and inside WordPress. It cannot judge text drawn over the plan. Those colours were worked out separately: at least 4.8:1 on every fill, with an outline that keeps hatching off the letters.
- **Keyboard:** every control was used without a mouse. The focus stays on what you used, or moves to its result. Dragging always has a typed alternative, including every corner of a lot or building.
- **Screen readers:** progress and outcomes are announced in one line each. The announcements were checked in the page, not by listening to VoiceOver, NVDA or TalkBack.
- **Narrow screens and zoom:** nothing runs off the side at 320 px, which is the same as 400% zoom on a 1280 px screen. Wide tables scroll by themselves.
- **Contrast:** text is at least 5.9:1 on the page. Field borders are at least 3.4:1.

Known limits: on narrow screens the tables turn into labelled lines, so a screen reader may read them as text and not as tables. The band charts and side views have a one-line description, and the band table holds the numbers.
