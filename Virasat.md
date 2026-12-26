Virasat helps families discover stories in each other’s voices and find a reason to call again. The proposed hackathon track is [Call Family More](https://www.sarvam.ai/year-end-hackathon#tracks).

# In scope

- **Discovery leads the experience.** Virasat acts as an investigative historian. It looks for links, gaps and apparent disagreements across memories, proposes possible explanations and lets relatives investigate and confirm them.

- **The family museum is a fully explorable pixel-art world.** People walk through ancestral spaces, interact with objects and hear the stories behind them. The world changes as relatives contribute memories.

- **Desktop browser first.** Use keyboard movement and mouse editing for the current build.

- **Nostalgic Indian magical realism.** Ground each place in everyday Indian life and its era. Let light, clouds and subtle movement mark the moment a memory returns.

- **Travel across generations by rail.** Walk from the ancestral home through the neighbourhood to the station. Board a train to explore places and eras from the family’s history.

- **Clouds lift in three stages.** The storyteller sees a temporary preview while speaking. They check the interpretation and confirm their account to save a discovery. Visitors with access follow its clue to see the clouds part, colour return and the object become interactive.

- **Each family shares a persistent multiplayer world.** Relatives can explore together. When one person reveals a discovery, everyone with access shares the change, including relatives who visit later. Each contributor controls who can see their memories.

- **Keep each perspective with its evidence.** Each account retains its speaker, original contribution and supporting material, subject to the owner’s sharing choices. Relatives can endorse or challenge an interpretation. Agreement never overwrites an earlier account.

- **Rebuild the world after a withdrawal.** Recheck each affected detail against independent sources the viewer can still access. Keep supported details, fade unsupported ones and restore clouds where the last evidence for an area disappears.

- **Family calls come first.** Virasat helps relatives prepare questions and capture memories after a conversation.

- **Proximity voice** lets relatives speak when their characters are nearby.

- **Private calls** let two relatives talk away from nearby listeners.

- **Storytelling gatherings** bring invited relatives around the courtyard bonfire. The family can choose AI assistance during a gathering.

- **Recording requires explicit consent.** Ordinary calls and nearby conversations start with recording off. Each participant chooses whether to take part in the selected recording mode. Speakers review what enters the archive.

- **Storytelling microphone.** A storyteller starts and stops a recording of their own voice.

- **Memory rewind.** Participants can opt into a temporary rolling audio buffer. Someone can request a recent moment for review.

- **AI session curation.** With everyone’s permission, a recorded gathering becomes a set of suggested stories. Contributors check the clips and speaker names before sharing.

- **Remove declined contributions and seek fresh approval.** Rebuild the story from the remaining material. Everyone still featured must approve the revised version before it enters the archive. Unresolved drafts expire after seven days.

- **Voice invitations** let a relative open a link, listen and reply without installing an app.

- **Optional AI interviews** let a relative explore a memory independently through follow-up questions in their language.

- **Private family circles** let invited relatives explore shared discoveries and add stories, photos and corrections.

- **Storytellers own their contributions.** They choose who can access each memory and control any expansion of its audience.

- **The creator chooses how a time capsule appears.** Each capsule can stay hidden until release or appear as a sealed envelope to its intended recipients.

- **The creator chooses when it opens.** Support a specific date, a recipient’s birthday at a chosen age, or a life milestone such as graduation.

- **Memory Guardians confirm life events.** The creator names a trusted relative who can confirm the occasion. This role grants no access to the recording. The creator may choose a fallback date for automatic release if the event remains unconfirmed. Without either trigger the capsule stays sealed.

- Use several Sarvam products where they help families contribute or understand each other. Prioritize the idea’s value over build speed.

- **Onboarding adapts to the family.** A conversational guide accepts a spoken memory, photo or question. It asks about the people involved, builds the family tree gradually and surfaces the first discovery as the conversation unfolds.

- **The Ancestral Home is the flagship demo.** One family journey connects the courtyard mango tree, the search for a fabric shop in Lahore and a time capsule that brings the player home.

- **Hybrid pixel art.** Match spoken objects to a curated library, adapt their appearance and place them according to the story. Generate artwork for unfamiliar objects. Keep the memory accessible while the artwork is pending.

- **Dec 26 checkpoint • Voice-to-world generation.** In a playable pixel-art courtyard, Saaras transcribes a spoken memory and Sarvam 105B identifies what it describes. The storyteller previews and confirms the detail, then approaches the clue to reveal the object.

- **Detect spoken languages automatically.** Accept the [Saaras speech recognition range](https://docs.sarvam.ai/api/api-guides-tutorials/models/saaras) without requiring a language choice. Use the same world rules across languages. Verify Hindi, Hinglish, English and Punjabi first.

- **Adaptive live previews.** Show the transcript as the speaker talks. At a natural pause, preview only details the speaker has described clearly. Corrections update the same object. Review the complete account before confirmation.

- **Edit by voice or mouse.** Storytellers can correct an object aloud, drag it into place, customise its appearance, undo changes and confirm the result.

- **Checkpoint artwork and placement.** Use curated pixel art, adapt visible details and place multiple objects according to spoken relationships. Preserve unfamiliar objects as labelled memory markers. Generating new artwork comes after this checkpoint.

# Tonight’s desktop build

1. Check live access to Saaras and Sarvam 105B with a short recording. Keep the key on the local server.

2. Build a walkable courtyard with a gate, a tree, a bicycle and a charpai. Connect the transcript to a temporary scene.

3. Verify voice corrections, dragging, undo, confirmation, cloud reveal and playback. Use the detailed Checkpoint 2 checklist below.

4. Record the working interaction, check link access and replace the earlier BolSaath form draft with Virasat before submission.

# Full project checklist

## The first discovery

- [ ] Start with a story, photo or question. If the person is unsure where to begin, offer a prompt about a familiar person or place.

- [ ] Ask one follow-up based on what the person shared. Accept “I don’t know” and keep the missing detail as a question for a relative.

- [ ] Preview the people and links the guide inferred. Let the storyteller correct a relationship, use a nickname or leave a person unidentified.

- [ ] Test “Mum said Nana might have had a shop in Lahore.” Keep Mum as the source, Nana as the person in the story and the shop as an unconfirmed memory.

- [ ] Show the first discovery with a concrete question to ask before another person joins.

- [ ] Let the contributor check the clue against the original and pick someone who might know more.

- [ ] Check that someone with no photo and no known dates can still begin.

## From a family call to a shared story

- [ ] Offer a question about the shop before the call. Afterwards, let the caller save a recollection in their own words and credit the person who told them.

- [ ] Open an invitation in a second browser. Show who asked the question and who can hear the reply. Keep the rest of the museum private.

- [ ] Offer an interview after the first reply. Let the storyteller skip a question, stop or review answers before sharing.

- [ ] Let an invited relative add a photograph or suggest a correction. Keep each contribution attached to its author.

## Ownership and time capsules

- [ ] Start with a private draft. Show the storyteller exactly who can listen before they share. Let them change the audience later.

- [ ] Verify that a family organizer cannot widen another person’s audience. Check this with a guest reply and a circle member’s recording.

- [ ] Combine a family photo with a private recording. Show the link only to people who can access both. Check the public portion of the family album for leaked captions, questions, names and transcripts.

- [ ] Remove access to one source. Recheck old links, search, translations and discoveries. Keep independent contributions available to their own audiences.

- [ ] Preview the recipient’s view before sealing. Keep a surprise out of search, family trees, activity counts, AI hints and notifications. For a visible envelope, show the sender and opening condition while keeping the contents private.

- [ ] For a date, confirm the time and time zone. For an age, preview the birthday for each recipient and resolve missing dates before scheduling.

- [ ] Preview a graduation capsule with the guardian, recipient and optional fallback date. Explain that the fallback can open the capsule even if graduation is delayed.

- [ ] Test with a guardian who can see the event and recipient. Verify they can confirm the event and cannot read, play or reshare the contents through that role.

- [ ] Test guardian confirmation before the date, the date arriving first, and no confirmation with no date. If both triggers arrive together, release the memory once and send one notification.

- [ ] Let the creator change or cancel a pending release. Verify that an old confirmation link cannot open a changed or cancelled capsule.

- [ ] Test a capsule just before and after release, including direct audio links and a relative outside the audience. Use a short scheduled release in the demo.

## Connecting two accounts

- [ ] Let a relative hear a question in their language, record an answer, review it and choose who can listen.

- [ ] Use Saaras to transcribe the original audio. Check that tapping a line replays the right words. Translate the excerpt separately with Mayura.

- [ ] Use Sarvam 105B to compare accounts the viewer can access. Tie each claim to a playable excerpt or a specific passage. Keep the speaker’s words alongside the translation.

- [ ] Test the two homes story. Dadi remembers moving to Delhi in 1965. Papa remembers a birthday in Amritsar in 1966. A birthday establishes where someone celebrated, leaving where they lived open.

- [ ] Offer a neutral question before showing the proposed explanation. Ask “Where were you living around your fifth birthday?” so the suggestion does not steer the answer.

- [ ] If Chachu recalls two moves, ask about the route and dates. Let each relative endorse, dispute or leave open a proposed link. Preserve each account and who said what.

- [ ] Revisit a theory when a source changes. Verify that a rejected theory stays dismissed unless fresh evidence gives the family a reason to reopen it.

- [ ] Turn the unresolved detail into a question for a call. Offer spoken playback with Bulbul. Let the family add a reply afterwards.

- [ ] Test two different homes on the same street. Keep both memories separate when the family rejects a match.

## Walking through the family museum

- [ ] Try an illustrated courtyard with a radio and an old sewing box. Make both easy to spot and reach with a keyboard. These objects are examples.

- [ ] Open the sewing box, listen to a relative describe a wedding outfit and follow the story to a photograph. Closing the story should return the visitor to the box.

- [ ] Let a visitor ask who made the outfit. When a relative replies, show what changed near the original object so the visitor can pick up the story.

- [ ] Check the same room with two different audiences. A hidden capsule or private reply should leave no visible clue for anyone outside its audience.

- [ ] Let a relative arriving through a question link hear it and respond directly, then offer a way into the world if they belong to the circle.

## Travelling to a family memory

- [ ] Follow a clue from the house to the station. Preview the destination, whose account it comes from and how certain the date is. Keep a memory with an unknown year accessible.

- [ ] Try a Lahore shop story with only one accessible voice clip. Distinguish what the speaker recalls from the artist’s interpretation. Let visitors replay the excerpt on location.

- [ ] Start at a visible station with a path home. Keep unknown parts of the neighbourhood under clouds. Let a visitor hear what the family knows so far.

- [ ] Preview a tree while the storyteller describes it. Try changing “in front of the shop” to “behind it”. Move the preview and verify that cancelling leaves no clue or gap in the clouds.

- [ ] Confirm the corrected account and check that only the chosen audience can find its clue. Confirmation records what the speaker remembers. Other accounts can still differ.

- [ ] Follow the clue to the shop. Let the clouds part there, keep neighbouring areas covered and make the tree playable. If only the city is known, mark the layout as imagined.

- [ ] Leave halfway through the reveal and return. Check that the visitor can still reach the tree and replay the recording without creating a duplicate.

- [ ] Add a memory of blue shutters. Restore their colour and let the visitor replay the line that supplied the detail. A second version in another colour should remain available alongside the first.

- [ ] Reopen the scene as another relative. A private contribution must leave no telltale gaps in their clouds. Recheck the scene after the owner withdraws access.

## Withdrawing a published memory

- [ ] Remove Dadi’s clip about a mango tree. If Papa independently remembers a tree but never named its species, keep the tree and remove the mangoes.

- [ ] Test a translated transcript, an AI summary and a relative quoting only Dadi. Trace each to the original so repetitions cannot keep the detail visible. Preserve the relative’s own contribution within its permissions.

- [ ] Remove the last accessible source. Check the scene, railway board, historian prompts and search results for unsupported details. Verify that unrelated discoveries remain reachable.

- [ ] Repeat with two viewers who can access different sources. Check that the world updates correctly for each on both live and returning devices.

- [ ] Ask a relative about one missing detail. Return after a reply and find what changed, who contributed it and where the previous account can be heard.

- [ ] Visit one place in two eras. Preserve the selected story when returning home. Check that visitors can reach the station again without replaying onboarding.

- [ ] Verify that a private memory never reveals a destination, era or object to someone outside its audience.

## Sharing a world across devices

- [ ] Open the same street in two browsers. Show both relatives walking. Trigger one discovery and check that both see the tree and can play its source.

- [ ] Reach the clue at the same time. Confirm that the world gains one tree and one discovery entry.

- [ ] Let everyone leave. Rejoin from a third authorised account and find the tree still there. Offer a replay of the reveal without resetting the world.

- [ ] Try a family photo shared with everyone and a private voice clip about it. A relative outside the clip’s audience should see the photo without a playback indicator, hidden detail or notification.

- [ ] Revoke access while someone is exploring. Reconnect after a network drop and check current permissions before restoring objects or showing activity.

## Talking together

- [ ] Show who can hear you before enabling the microphone. Offer mute and leave controls. Allow listening with microphone access turned off.

- [ ] Move two characters into and out of earshot. Check that a third relative in another room cannot hear them.

- [ ] Take a private call beside the bonfire. Verify that nearby guests hear neither side and that ending the call leaves the microphone muted until the speaker rejoins.

- [ ] Invite a relative to join a gathering directly from a link. Let them listen and join the conversation without walking across the map.

- [ ] Try a gathering with and without the AI guide. Check that a suggested question draws only on memories available to the whole group.

## Turning a conversation into a memory

- [ ] Show the recording mode, active indicator and stop control. Test a late arrival and a participant withdrawing consent. Pause group capture before an unapproved voice can enter the recording.

- [ ] Record a solo story while others listen. Verify that only the storyteller’s audio track is saved.

- [ ] Try saving the last minute of a conversation. Exclude anything said before consent. Expire unsaved audio and clear the buffer when rewind ends.

- [ ] Review AI suggestions for a gathering with overlapping voices. Let speakers correct names, trim clips and reject a suggested story.

- [ ] Have one speaker approve and another decline. Remove the declined contribution from the sound, transcript, translation and proposed discoveries. Rebuild the summary using only the remaining evidence.

- [ ] Check for speech picked up by another microphone. If a clean edit is impossible, omit the shared passage and offer a new recording.

- [ ] Show the revised clip and audience to every remaining speaker. Reject approvals for older versions and keep the draft out of the museum while anyone is still deciding.

- [ ] Show the expiry time. Test seven days of silence, a revision on day six and an approval link opened after expiry. Proposed rule: count from the first draft so edits cannot keep it alive indefinitely.

- [ ] Confirm the selected audience before publishing and check that only approved memories can change the world.

## Preserving different accounts

- [ ] Open a wedding story with two different remembered dates. Show “February 1978 · exact date disputed” and allow playback of each account.

- [ ] Label the invitation date as the planned date. Let viewers inspect the invitation and distinguish an AI suggestion from a relative’s own words.

- [ ] Add a relative’s explanation and reopen the story. Verify that both clips still play, the source of each date remains clear and the family can add a new perspective.

- [ ] Hide one account from a test viewer. Check that the museum summary and any prompts reveal only details supported by sources that viewer can access.

- [ ] Try an unrelated reply. Save it as a separate story and leave the original question open.

## The Ancestral Home walkthrough

The following fictional example uses a blue fabric swing to connect all three stories. The family confirms the evidence and controls what gets shared.

- [ ] **Courtyard.** A relative remembers a swing under a mango tree. Show the preview, confirm the account and walk to the tree. A second player sees the same clouds lift.

- [ ] **Conversation.** A family photo shows a blue cloth swing. Ask “Where did the cloth come from?” Let another relative recall that Dada brought it from his shop in Lahore. Keep the photo and the recollection separately accessible.

- [ ] **Railway.** Follow the lead to Lahore. At the illustrated shop, play the exact line about the cloth. Leave the shop address unknown unless a source supplies it.

- [ ] **Homecoming.** Back in the courtyard, a guardian confirms a graduation in the demo. Only the intended recipient can open Dada’s recording about making the swing. Test that travelling home alone cannot unlock it.

- [ ] **Final scene.** Revisit the swing together. Offer the recipient a question to ask on a call without exposing the private recording to anyone else.

## Turning spoken details into objects

- [ ] Give each artwork a size, ground contact point, walkable boundary and supported variations. Test a tree, a charpai and a swing that can hang from a branch.

- [ ] Try “नीम के पेड़ के नीचे लाल चारपाई थी।” Match the neem and charpai, colour the weave red and place it in the shade while leaving the doorway clear. Keep the source words for each detail.

- [ ] If only mango artwork exists, preserve the word “neem” and show a labelled marker. Let the storyteller replay the memory and continue exploring.

- [ ] Propose new artwork using only the needed visual details. Check palette, pixel scale, transparent edges and placement. Preview it for the storyteller before replacing the marker.

- [ ] Simulate a delayed result after a correction or withdrawal. Check that the old artwork cannot reappear and retries cannot duplicate a discovery.

- [ ] Open the scene on another device. Verify it uses the same accepted artwork and placement for viewers with access.

## Art direction for the first courtyard

- [ ] Before the story, keep a clear path from the veranda to a patch of cloud. Try worn limewash, a hand pump and a moving clothesline in warm afternoon light. Keep the space for the discovery open.

- [ ] During speech, show a translucent preview with a clear label. Let the player see and correct the proposed position while the clouds remain in place.

- [ ] On approach after confirmation, part only the nearby clouds. Let the tree cast a shadow and, if the story mentions a swing, let it move once. Let the light settle so the object feels at home.

- [ ] Check the scene at desktop window sizes. Keep pixels crisp, preserve a clear path and show a readable replay prompt. Test with motion reduced and sound off.

## Checkpoint 2 checklist · Voice to world

- [ ] Verify the live Sarvam connection with a short Hindi clip. BolSaath previously tested an invalid key against text-to-speech. Saaras and 105B still need a successful request.

- [ ] Make the courtyard walkable. Place the first clue within a few steps and keep a clear route back after the reveal.

- [ ] On a laptop, walk to the tree with the keyboard, interact, replay a story and return to the courtyard. Keep movement keys inactive while typing corrections.

- [ ] Try a denied microphone request and an interrupted recording. Show what was captured and let the player recover before confirming.

- [ ] Record “आँगन में आम का पेड़ था।” Show the transcript and the words that support the proposed mango tree. Preserve the original audio for replay.

- [ ] In four fresh scenes, describe an old red bicycle beside the gate in Hindi, Hinglish, English and Punjabi. Compare the object, colour, age and location. Record observed results separately for each language or speech pattern.

- [ ] Try “Gate ke paas red cycle thi” and then “Gate ke paas red cycle nahi thi.” Verify that mixed speech preserves the negation. If recognition is wrong, let the speaker replay the audio, edit the text or retry before confirming.

- [ ] Test a mid-sentence correction such as “लाल थी… नहीं, नीली थी।” Verify the preview shows one blue bicycle. If the final colour is unclear, ask the speaker.

- [ ] Pause after “beside it” and resume with “a neem tree.” Keep the bicycle still until the second object is clear. A pause alone never saves a memory.

- [ ] Deliver the red preview after the blue correction. Ignore stale results and retain one blue bicycle. Cancel and check that a delayed response cannot restore the preview.

- [ ] Stop speaking while a preview is still loading. Reconcile the complete transcript with the scene before enabling confirmation. On network loss, keep the draft available for review or retry.

- [ ] Have 105B identify the object, location and uncertainty. Leave the exact spot open when the speaker gives only a broad location.

- [ ] Preview the object. Let the speaker correct, cancel or confirm. Keep the scene unchanged on cancellation or a failed request and allow a retry.

- [ ] Drag the bicycle to the right of the gate, then say “Actually, it was blue.” Keep the chosen position and change only the colour. Test that a delayed AI response cannot undo the drag.

- [ ] Undo the colour change, then the move. Check the reverse order too. Show the final preview before saving.

- [ ] Try to drop a bicycle across the only doorway. Keep the previous position and suggest a nearby clear spot for the speaker to approve.

- [ ] Preserve the original recording and distinguish a storyteller’s later edits from details taken from speech.

- [ ] Approach the confirmed clue. Part the clouds locally, restore colour and interact with the tree to hear the original voice.

- [ ] Change one detail at a time. Compare a red bicycle by the gate with a blue bicycle by the gate, then a blue bicycle by the well. Only the requested attribute or position should change between fresh trials.

- [ ] Try “नीम के पेड़ के नीचे लाल चारपाई थी।” Confirm both objects appear, the charpai is red and sits in the shade, and the player can reach it.

- [ ] Name an object outside the library. Check that a labelled marker preserves the words and playable source. Try “There was no mango tree” and confirm that no tree appears.

- [ ] Time the real recording, transcription, preview, confirmation and reveal. If the full sequence exceeds 15 seconds, record the live interaction from the transcript onward and keep the original voice audible.

## Hackathon milestones

- [ ] By Dec 26 at 11:59 PM IST, show one real Sarvam feature in a 15-second recording. Check the public link and submit [Checkpoint 2](https://tally.so/r/q5Pq27) with the registered email.

- [ ] By the end of Dec 29 IST, demonstrate a complete family interaction using approved demo clips. Check setup instructions, playback, language support and access in a second browser. Verify the [final submission route](https://www.sarvam.ai/year-end-hackathon/faq).

# Deferred

- Revisit mobile play, navigation, touch editing and PWA installation after the desktop prototype. Test interruptions, orientation changes and microphone recovery when mobile work resumes.

# Open questions for the full family experience

- Should a new reply begin as a private draft or be addressed to the person who asked?

- How should longer stories and memories with no matching accounts be handled?

- How can a guest return to review or withdraw a recording after closing the invitation?
