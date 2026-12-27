# Hanoi with Reachy

A self-guided study for phones and desktops. Serve the repository root over HTTPS or localhost. All rounds use three pegs. Participants try three rings alone (2 minutes), report stress, then try five with Reachy (3 minutes). The final questionnaire ends the main study. A separately recorded six-ring challenge includes two optional follow-up questions. They can drag disks, tap two pegs, or use the keyboard. The goal is the last peg in each round. Participants can see the board before starting. Disk movement unlocks when the timer starts.

## Participant links

After consent and the initial stress rating, Reachy explains the goal, the rules and the minimum moves using the assigned voice. Only the untimed three-ring introduction offers replay. Starting the solo timer stops the audio and hides Reachy. Reachy welcomes the participant back before the second timer starts. The assignment event includes `rulesBefore: "solo"` to distinguish this flow from earlier sessions. Treat the first round as an unassisted performance baseline after exposure to the assigned voice.

Add `?participant=P001` to prefill a pseudonymous code or let the site generate one. The initial survey optionally asks for age in whole years and sex (Female, Male, Intersex or Prefer not to say). Only the **before** record carries these responses. Skipped answers and older records stay blank. The summary joins them by run ID as `age_years` and `sex`. Avoid publishing individual demographics or small identifiable groups. The participant provides consent and three stress ratings: before, between rounds, and after. The final questionnaire also captures their experience with Reachy. The app assigns a condition once per run after consent. Use [the preview page](preview.html) to compare versions or try the full study without uploading anything. Share the plain study link with participants.

Both rounds record moves, illegal attempts, time, and outcome. The assisted round also records requests, proactive offers, and whether the next legal move followed the latest hint. Free-text questions are omitted from exports. All five records share a run ID and participant code. The board and order both change across rounds, so the difference between rounds combines board difficulty, practice, and assistance.

## GitHub Pages

Upload this folder's contents to the root of a GitHub repository. In **Settings → Pages**, publish from the main branch and root. Use the resulting HTTPS link. Every image and video used by the site is in this repository. No simulator or Python server is needed on participants' devices.

## Google Forms

1. In the Google account that will own the results, create an Apps Script project. Paste `integrations/Code.gs` and run `createStudyForm` once. Authorize Forms access. Open the resulting form from the execution log. Link a response spreadsheet from the form's Responses tab if desired.
2. In Apps Script project settings, set the script property `SITE_ORIGIN` to the Pages origin, for example `https://YOUR-NAME.github.io` without a path or trailing slash. Set `studyOrigin` in config.js to the same origin. Other origins and any link containing the preview parameter disable uploads.
3. Deploy as a Web app running as the owner, with access set to Anyone so invited participants can submit without signing in. Copy the deployed HTTPS `/exec` URL into `formsEndpoint` in `config.js` and publish the change.
4. To test without adding responses, send synthetic requests with `validateOnly=1` and omit the run ID. A valid dry run returns `checked=true` and `ok=false`. The page confirms success only after Google acknowledges submission. A blank endpoint explicitly enables preview and local JSON download.

The Apps Script endpoint accepts public submissions. Its origin check limits where acknowledgments are sent. Treat unsolicited rows as possible and distribute unique pseudonymous participant codes. Avoid real names in links. The questionnaire is for a research pilot. The rapport items are exploratory, and the timer and behavior logs measure task performance and help use.

## Protocol version 5

The pilot (v4) used four rings in the assisted round and a separate optional five-ring task. Version 5 uses five rings for the main assisted task. Both voices greet the participant and use the same three encouragements after following a clue, at most once per 15 seconds. The log associates each encouragement with its hint. It counts displayed messages even if muted. A solved puzzle goes directly to the closing reaction.

The final questionnaire uses the recorded events. Everyone answers stress, warmth, reuse and perceived voice. Naturalness appears only if the voice was heard. An offer or request without a clue adds only the initiative item. A displayed clue also enables guidance style, competence and the four rapport items. Inapplicable answers stay empty. The server records study version, interaction (none, contact, clue), and encouragement count. Always report the number eligible alongside rapport scores. Assistance is self-selected or triggered by progress, so comparing recipients alone can introduce selection bias.

The class protocol `voice-initiative` independently varies recorded US English voices (Lily, a higher Heart, and Atlas, a lower Michael) and assistance timing (active or on request). All four arms use collaborative wording. Each run draws one of four combinations with equal probability, without balancing or persistence across reloads. Speakers also differ in timbre and prosody. Interpret the comparison as two voices. Check perceived gender and naturalness before making broader claims.

Keep the protocol fixed throughout a cohort. The researcher can edit `protocol` in config.js before deployment for a separate pilot.

| Protocol | Randomized comparison | Held constant |
| --- | --- | --- |
| voice-initiative | Lily or Atlas x active or on request | Collaborative |
| voice-style | Lily or Atlas x collaborative or directive | Offers enabled |
| voice | Lily or Atlas | Collaborative, offers enabled |
| style | Collaborative or directive | Lily, offers enabled |
| warmth | Encouraging or matter-of-fact wording | Lily, imperative move, offers enabled |
| initiative | Offers or on request only | Lily, collaborative |

Active assistance starts a new interval at the start and after every move reducing shortest-path distance to peg 3. A legal detour, an illegal attempt or tapping Wait leaves this interval running. Offer help at 15 s and supply a clue at 25 s, once per interval. No duplicate clue if the current advice is visible. In request-only mode, there are no timed interventions. Both voices use identical captions, matched gestures, the same planner and numbered pegs. Typed questions select a rule and next move locally. Playback failure preserves captions and logs the error. A generic fallback voice would change the assigned speaker. No live model or API key is required.

## Working with records

Each of the five study stages records **Voice** (Lily or Atlas), **Help style** (Collaborative in the voice-initiative protocol) and **Initiative** (Active or Passive). These are assigned experimental conditions, even if the participant never requested help, muted playback, or completed the task before an offer. For an existing form, run `setupMeasurements` in the owning Apps Script project once before updating the web app deployment. This adds missing fields and checks the assignment and measurement fields without submitting responses.

Earlier rows may only have the compatibility labels friendly or direct. For these, recover assignment fields from the assignment event using the UUID part of Record ID, never just the participant code. An optional challenge has a distinct UUID, round=bonus and parentId. The CSV summary maps Passive to on_request for compatibility and also provides assistance_mode. A missing assignment stays unknown.

Both timed rounds are sent when they end, separately from the questionnaires. Ratings of perceived voice, naturalness, style and initiative are saved with the final questionnaire. An interrupted study may have partial data. Only a confirmed upload is saved remotely. The page offers retry and JSON download if a save fails. The participant's own ratings of initiative and naturalness are separate from assignment. They may be missing when no assistance occurred or the participant did not hear Reachy.

Download the linked response tab as CSV and run `python integrations/session_summary.py responses.csv summary.csv hints.csv` locally, outside any published folder. Use a new output filename. The script joins the five stages by run ID, reports incomplete runs and omits participant codes. Separate versions 4 and 5 and filter on the chosen protocol. A blank version can indicate older data or no task timeline. Never commit study data. Count a hint as followed if the next legal move matches. Superseded hints and those without a subsequent legal move have no observed outcome. First request excludes accepted offers and automatic hints. For each source (automatic, offer, button, typed), divide followed by scorable when scorable is positive. elapsedMs records time to the next legal move. Check hint_unresolved and hint_superseded separately. The exploratory rapport score averages four items (understood, comfortable, coordinated, connected).

## Media

Regenerate with `record_voice.py` and `record_clips.py` using the sibling Reachy Studio environment and local models. The generated captions, Kokoro WAV files and MuJoCo video are hosted statically. Rebuild lines.js with the audio so captions stay aligned.

### Reading the response sheet

- Use the **Study stage** column to select a stage. For the main assisted task select **Round = assisted**. The historical optional five-ring task has **Round = bonus**, a separate run ID and a parent link in its timeline. Leave it out of the primary comparison.
- **Start UTC** and **End UTC** come from the participant's device. The Forms timestamp records when Google received the row. Round times are milliseconds since timer start. Intro events use `preMs` since the untimed introduction began. An offer timestamp measures elapsed round time. Its `waitMs` measures time since the last progress move or start.
- Read each entry in **Hints** as elapsed ms, source, disk, source peg > destination peg, followed, delay until next legal move. An unobserved or replaced hint has no follow delay. The optional hints CSV has one line per clue, including trigger time, playback, result and delay. It includes the optional challenge with a separate round label.
- **Sound at start**, playback counts and the event log show what the website played, muted, interrupted or failed to play. A playback start cannot establish that someone heard the voice. Keep the perceived voice question separate. The assigned speaker is Lily or Atlas regardless of playback. A typed question may play a rule and then the clue. The hint export uses the clue audio itself.
- A blank first request means no independent request was recorded. A blank rating or rate is missing or inapplicable. Zero stress and zero requests are valid. Older runs may lack the new columns. The reader also recognizes older perception events and compressed timelines.

Run `node integrations/assignment.test.cjs` and `node integrations/measurements.test.cjs` for offline checks of the form mapping, scoring and retry handling.

## Live results

Open **Reachy Live** in the private response spreadsheet. Its formula references the entire response range and recalculates as rows change. The two blocks use the Google Forms timestamp of the first `before` row in Israel time, falling back to the earliest available row for that session. Wave 1 includes 24 December 2026 at 21:01:56. Later starts belong to wave 2. A missing time on the cutoff date is counted separately. Sessions keep their original wave even if they finish later. The two voice columns marked + and − show active and on-request collaborative help. Totals include all conditions and versions.

Use **Reachy → Detailed dashboard** for charts, filters and comparisons within study version. It reads fresh results on open and tries to refresh every 15 seconds while visible. If Google blocks background requests, use Reachy Live or reopen the detailed view. The local export and public CSV viewer are offline snapshots.

To install on another private response spreadsheet, add `integrations/ReachyDashboard.gs` to its bound Apps Script project, reload Sheets and choose **Reachy → Live results**. No public web deployment is needed. Keep this project separate from the intake receiver. Rebuild with `node integrations/build-live.cjs` after changing the report or live source, then run `node integrations/live.test.cjs`.

After final questionnaire confirmation, players may finish or try six rings with the same Reachy for five minutes. The challenge uses a separate UUID, a parent ID in the assignment event and **Round = bonus**. The form receives a compatible assisted-stage record immediately after the round. A separate optional **bonus_feedback** response uses that same bonus UUID. The receiver accepts it only for a matching six-ring game and participant. Skipping leaves ratings blank. The main questionnaire, wave totals and primary metrics exclude both bonus rows.

The two 1–7 questions ask about the usefulness of having Reachy available and the likelihood of choosing Reachy again. They also apply to players who never saw a clue. Compare ratings with logged requests, accepted offers, automatic hints and next legal moves. These are self-selected bonus players. Avoid treating the group as a random sample of the whole study.

The live table has six-ring results in rows 37–50. Rows 37–38 count games, rows 39–46 count events, row 47 divides followed hints by scorable hints and rows 48–50 show questionnaire count and mean ratings. Row 51 counts all bonus games, including older five-ring bonus runs. When upgrading an existing project run setupMeasurements on the receiver first, update its existing deployment and then run upgradeBonusResults in the private bound script. A clean installation can use Live results directly.

For manual QA, use [the full no-upload preview](https://abkimc.github.io/hanoi-reachy-study/?preview=full) and look for “Preview · no uploads”. Preview data stays in the page unless you explicitly download a copy. Run `node integrations/play.test.cjs` to verify solver decisions and preview interactions and `node integrations/flow.test.cjs` for fully intercepted intake tests. Neither writes scores to disk or Google.

## Repeat the analysis

Open [analysis.html](analysis.html) locally or from Pages and choose the CSV downloaded from the linked response tab. It reads the selected file on this device. No participant data is bundled with the public page. Set the date range (day/month/year in the sheet, or ISO), study version, and whether questionnaire ratings require an observed clue. The latest-day button uses the latest session start in the file. Start dates keep sessions crossing midnight together. The chart uses round duration including timeouts and stops. The solved-only mean is also shown. Paired stress uses participants with both endpoint ratings. Pilot rapport includes everyone with all four answers by default. Use the clue filter for a comparable subset. Stage rows form sessions by UUID. Repeated stages retain the first occurrence with a warning. Reused codes are counted separately from sessions. Bonus rows are excluded. Four-condition tables include collaborative arms only. All comparisons are descriptive, sensitive to nonresponse and selection into help use.

To create a private offline copy with a snapshot, use `node integrations/report.cjs responses.csv ../private.html` and a new filename outside the repository. It stores participant codes and summarized answers. Keep that file private. Importing a new CSV replaces the displayed analysis in memory. Run `node integrations/report.test.cjs` for synthetic checks. With Playwright and Chrome installed, run `node integrations/flow.test.cjs` from the repo root to exercise the six survey paths with intercepted responses.
