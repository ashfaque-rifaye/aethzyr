# Requirements: Retro OS shell (VHS dual boot)

## Introduction
The experience plays inside a CRT TV, inspired by The VHS Retrominder. Each OS is a VHS tape: GhostOS 98 (PC-style) and Phantom System 8 (classic-Mac-style). Both are original, with no third-party trademarks. On phones, the same apps run in the GhostPilot handheld layout.

## Requirement 1: VCR boot
1. THE boot screen SHALL show two labelled tapes and a VCR deck. Choosing a tape SHALL boot that OS.
2. THE screen SHALL show a VHS on-screen display (PLAY ▶, tape counter, channel).
3. THE boot screen SHALL offer the 90-second Blackout Challenge.

## Requirement 2: Switching OS
1. WHEN the user chooses Switch Tape, THE shell SHALL play a rewind transition, then load the other OS.
2. App state (open pages, mailbag, keys) SHALL survive the switch.
3. WITH reduced motion on, THE transition SHALL be a simple fade.

## Requirement 3: GhostOS 98 skin
1. Bevelled windows with title bars, minimise and close controls, a taskbar with the "Haunt" start button, a tray signal lamp and a clock.
2. A Start menu with Programs listing every Ghost Signal app, plus Switch Tape and Sign Off Air.
3. Desktop icons for the main apps and a Graveyard (trash).

## Requirement 4: Phantom System 8 skin
1. A menu bar with a ghost menu listing every app, platinum pinstriped windows, and a control strip.
2. Default buttons and alerts in the classic style.

## Requirement 5: Apps (shared across skins)
Every app runs in either skin: Haunted City, The Station, Receiver, Listen, The Operator, Telegram Office, Morse Beacon, I'm Safe, Pass It On, Numbers Station, Read On Air, Shelters plus Pin Board, Mailbag, Poster Maker, Control Panel, Setup Wizard, and Challenge Results.

## Requirement 6: Real alerts override everything
1. WHEN a genuine emergency page arrives, THE shell SHALL pause the "tape", dim the desktop, and show a full-width Clear Channel alert.
2. THE alert SHALL be readable without any effects, and SHALL offer: Ask the Operator, Read aloud, Back to desktop.

## Requirement 7: Signal Lost state
1. WHEN no signal has arrived for 10 minutes and the device is offline, THE shell SHALL offer the Signal Lost screen, listing saved pages and actions (Mailbag, Listen nearby, Morse).

## Requirement 8: Mobile (GhostPilot)
1. Below 768 px wide, THE shell SHALL use the GhostPilot handheld layout: an LCD screen, a launcher with every app, and hardware-style buttons. All touch targets SHALL be at least 44 px.

## Requirement 9: Accessibility
1. Mood setting: Plain, Haunted or Full VHS. Plain removes scanlines, static and rewind.
2. All windows and controls SHALL be keyboard-reachable, with visible focus.
