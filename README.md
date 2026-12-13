# Hanoi with Reachy

A self-guided study for phones and desktops. Serve the repository root over HTTPS or localhost. Each round uses three pegs and a five-minute timer. Participants solve a three-ring puzzle alone, report their stress, then solve a five-ring puzzle with Reachy. They can drag disks, tap two pegs, or use the keyboard. The goal is the last peg in each round. Participants can see the board before starting. Disk movement unlocks when the timer starts.

## Participant links

Add `?participant=P001` to prefill a pseudonymous code or let the site generate one. The participant provides consent and three stress ratings: before, between rounds, and after. The final questionnaire also captures their experience with Reachy. The app assigns a condition once per run after consent. Use [the preview page](preview.html) to compare versions or try the full study without uploading anything. Share the plain study link with participants.

Both rounds record moves, illegal attempts, time, and outcome. The assisted round also records requests, proactive offers, and whether the next legal move followed the latest hint. Free-text questions are omitted from exports. All five records share a run ID and participant code. The board and order both change across rounds, so the difference between rounds combines board difficulty, practice, and assistance.

## GitHub Pages

Upload this folder's contents to the root of a GitHub repository. In **Settings â†’ Pages**, publish from the main branch and root. Use the resulting HTTPS link. Every image and video used by the site is in this repository. No simulator or Python server is needed on participants' devices.

## Google Forms

1. In the Google account that will own the results, create an Apps Script project. Paste `integrations/Code.gs` and run `createStudyForm` once. Authorize Forms access. Open the resulting form from the execution log. Link a response spreadsheet from the form's Responses tab if desired.
2. In Apps Script project settings, set the script property `SITE_ORIGIN` to the Pages origin, for example `https://YOUR-NAME.github.io` without a path or trailing slash. Set `studyOrigin` in config.js to the same origin. Other origins and any link containing the preview parameter disable uploads.
3. Deploy as a Web app running as the owner, with access set to Anyone so invited participants can submit without signing in. Copy the deployed HTTPS `/exec` URL into `formsEndpoint` in `config.js` and publish the change.
4. Run one synthetic test on the published origin and verify that five rows labeled before, solo, between, assisted, and after appear. The page confirms success only after Google acknowledges submission. A blank endpoint explicitly enables preview and local JSON download.

The Apps Script endpoint accepts public submissions. Its origin check limits where acknowledgments are sent. Treat unsolicited rows as possible and distribute unique pseudonymous participant codes. Avoid real names in links. The questionnaire is for a research pilot. The rapport items are exploratory, and the timer and behavior logs measure task performance and help use.

## Protocol version 3

The default `voice-style` protocol independently varies two recorded US English Kokoro voices (Heart and Fenrir) and two ways of giving the same move (collaborative suggestion or directive instruction). Each run draws one of four combinations with equal probability, without balancing or persistence across reloads. Speakers also differ in timbre and prosody. Interpret the comparison as two voices. Check perceived gender and naturalness before making broader claims.

Keep the protocol fixed throughout a cohort. The researcher can edit `protocol` in config.js before deployment for a separate pilot.

| Protocol | Randomized comparison | Held constant |
| --- | --- | --- |
| voice-style | Heart or Fenrir × collaborative or directive | Offers enabled |
| voice | Heart or Fenrir | Collaborative, offers enabled |
| style | Collaborative or directive | Heart, offers enabled |
| warmth | Encouraging or matter-of-fact wording | Heart, imperative move, offers enabled |
| initiative | Offers or on request only | Heart, collaborative |

Offers require 25 seconds without a legal move or two invalid placements since the last legal move, with a 25-second cooldown and no pending offer or advice. Participants can decline, ignore or request help. Both voices use identical captions, matched gestures, the same planner and numbered pegs. Typed questions select a rule and next move locally. Playback failure preserves captions and logs the error. A generic fallback voice would change the assigned speaker. No live model or API key is required.

## Working with records

The existing Google Form still receives five stages. Round 2 is sent on final submission so its timeline can include the perception checks. A participant who closes the final questionnaire early leaves partial data. The legacy Help style column is a compatibility code (friendly for collaborative or warm, direct for directive or firm). Use the assignment event in both task timelines for the actual version, protocol, voice, style and initiative. Perception is the last event in the assisted timeline. Naturalness is absent if no voice was heard. Initiative is absent if neither side initiated help.

Download the linked response tab as CSV and run `python integrations/session_summary.py responses.csv summary.csv` locally, outside any published folder. Use a new output filename. The script joins the five stages by run ID, reports incomplete runs and omits participant codes. Filter on version 3 and the chosen protocol. A blank version can indicate older data or no task timeline. Never commit study data. Count a hint as followed if the next legal move matches. Superseded hints and those without a subsequent legal move have no observed outcome. First request excludes accepted offers. The exploratory rapport score averages four items (understood, comfortable, coordinated, connected).

## Media

Regenerate with `record_voice.py` and `record_clips.py` using the sibling Reachy Studio environment and local models. The generated captions, Kokoro WAV files and MuJoCo video are hosted statically. Rebuild lines.js with the audio so captions stay aligned.
