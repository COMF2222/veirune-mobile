# Veirune Mobile 0.2.0 UI/UX redesign

## Direction

The goal was a deeper UI/UX change, not a Yandex Music colour swap. The app keeps
Veirune’s own visual identity: an orange accent (`#ff5b24` in dark mode, deeper
orange in light mode), dark neutral surfaces and custom gradients. Account accent
colours and contrast guards still work. Flows, hierarchy and interactions borrow
the convenient mobile music patterns people know from Yandex Music.

## Navigation and screen structure

- Main tabs (**Home, Search, Library, Messages, Profile**) no longer have a
  global brand header. Each screen starts with its own top block and safe-area
  padding; subpages keep a compact sticky back/refresh bar.
- **Home**: personal greeting, Wave hero, quick-access tiles, horizontal ranked
  Popular chart cards, horizontal Continue listening cards, horizontal playlist
  rail and an Artists rail built from recent/liked uploaders.
- **Library**: collection tiles for Liked / History / Offline, search field,
  scrollable section pills, a hero shelf with cover, Play and Shuffle for
  Liked/History, then track rows or grid cards. Folders and smart playlists keep
  their actions.
- **Search**: floating input with clear control, recent searches stored on the
  device, a mood mosaic, genre suggestions and a clear result heading.
- **Profile**: cover hero with stats, a Settings shortcut in the header, grouped
  Music/Activity rows and a separate sign-out button.
- **Player**: bottom-sheet animation, drag/swipe down on the header to collapse,
  blurred cover backdrop, large cover, title/artist link row, like action,
  seek bar, transport controls and a bottom dock:
  **Player / Lyrics / Queue / Comments / More**. Queue is inside the player; More
  opens radio, sleep timer and sound/equalizer actions.
- **Mini player**: full-width bar attached above the bottom navigation with the
  artwork, title, play/pause, next and a top progress line.
- **Settings**: grouped cards, profile header, modern switches, custom range
  styling and a responsive app-icon grid.

## Editors’ picks removed

The mobile product no longer asks for or renders editors' picks: Home uses only
the Popular chart, track menus/players have no editorial button, Settings no
longer shows editor management, and the preference label now says only “Show
popular music”. Backend endpoints may remain for compatibility.

## Performance and stability

- Adaptive native player polling (faster while loading/playing, slower paused or
  in background); identical snapshots do not notify subscribers.
- Memoized artwork, lyrics and comments; Playlist/Track views avoid unnecessary
  effects during position ticks.
- Resource refreshes keep the last valid data instead of flashing skeletons on
  every revision; retries clear stale errors.
- Optimistic likes with rollback only when the SoundCloud request fails.
- Error boundary prevents a render error from leaving a blank screen.
- Reconnect on network return, visibility and app foreground refreshes requests,
  cloud state and the player.
- Queue duplication removed; Offline shows one clean download list.

## Chats and listening together

- **Messages tab**: search across friends, groups and messages, filter chips
  (All / Direct / Groups / Unread) with counters, conversation cards with time
  and unread badges, quick friend search results, and a redesigned new-chat and
  group-creation flow (name, member checkboxes, up to 9 friends).
- **Conversations**: group threads now show sender names/avatars, member counts,
  a members sheet, leave-group confirmation and music cards with artwork and a
  play action. Pending attachments appear as a removable chip above the composer
  so text and music can be sent together.
- **Shared listening room**: a compact headphone bar in group chats expands into
  a room panel with the current track, live progress, play/pause, next, seek,
  queue with the member who added each track, jump-to-track, join/leave room
  controls and a shared-track picker. Room changes are polled and applied to the
  mobile player; local play/pause changes are pushed back upstream, with drift
  correction so connected devices stay aligned. A mini-player badge shows when
  playback is in a shared room.
- **Music picker**: one sheet serves both message attachments and the shared
  queue. It searches all of SoundCloud (tracks/playlists or a pasted link), and
  offers Liked, Recent, Playlists and current player queue sources instead of a
  capped 30-item likes list. Queue mode allows adding several tracks in a row
  and adding an entire playlist (up to 30 playable tracks).
- **Share sheet**: now searches friends and also lists groups, so a track can be
  shared to a direct chat or a group chat; retry keeps the same idempotency
  nonce. The track menu and player More sheet can add the current track directly
  to the connected shared room.
- **Demo fixture**: includes a sample group, direct chat, messages and a paused
  shared room so the preview exercises the new screens without a backend.

- **Collaboration tools**: expiring invite codes/links (`veirune://join/CODE`)
  with a join-code entry in Messages; queue voting (moves tracks up) and likes;
  host-only playback, remote transfer and seek locking; quick emoji reactions
  and timestamped track comments; room session history with covers and
  participants; saving a session (optionally with the queue) to a private
  SoundCloud playlist; Group Taste recommendations from members' shared likes.
- **Offline room**: the last room snapshot is cached locally, mutations
  (playback, queue adds, votes, likes, reactions) are queued in an outbox and
  flushed before the next poll on reconnect; pending queue items and an offline
  indicator are shown in the room panel. Cache/outbox are cleared on sign-out.
- **Likes loading**: likes pagination now probes past a capped first page and
  de-duplicates offsets, so large libraries load completely. The music picker
  searches within the selected local source (all likes) or across all
  SoundCloud, auto-loads more rows while scrolling and shows the loaded count.

## Checks

Validated locally on Windows without publishing: `npm run check`, 64 shared
TypeScript tests, production Vite build, signed Android release build with
`testDebugUnitTest` and `lintRelease`, and staging for version 0.2.0 / build
2000 (12,185,721 bytes). Backend `test_chat.py` and `test_server.py` (53 tests)
pass; full discovery has two pre-existing environment-only errors. Real-device
Honor verification and iOS/Mac verification remain pending.
