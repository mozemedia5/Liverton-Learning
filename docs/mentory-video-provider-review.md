# Mentory video provider review

**Reviewed:** 2026-12-18. Prices are public list rates observed on the vendor pages below; re-check them and obtain a provider quote before enabling production billing.

## Recommendation and boundary

Keep the existing Cloudinary/course media flow unchanged until provider accounts, server credentials, upload/recording architecture, and budget ownership are established. For a future interactive classroom, LiveKit is the real-time room/participant layer; Mux is a separate recorded/on-demand asset, playback, and video-analytics layer. This is an evaluation only: neither provider is configured or active in GoLearn, and no credentials were supplied.

## Current published usage picture

| Provider | Relevant public terms observed | Main cost drivers |
| --- | --- | --- |
| LiveKit Cloud | Build: $0/month, 5,000 end-user WebRTC minutes and 50 GB downstream transfer included. Ship: starts at $50/month, includes 150,000 WebRTC minutes and 250 GB downstream transfer; overages shown at $0.0005 per WebRTC minute and $0.12 per GB. | Participant connection-minutes, downstream media transfer, and any recording/export/transcoding or optional agent services. The cited included minutes are participant minutes, not room minutes. |
| Mux Video | Pay-as-you-go has no platform/per-seat fee, includes 100,000 video delivery minutes/month and a $20 monthly usage credit. At 1080p basic on-demand, input is listed as free, storage is $0.003 per stored minute per month, and delivery is $0.001 per minute after the free allowance. The vendor’s default 1080p live estimate uses Plus quality: $0.03125 input per minute, $0.003 storage per minute/month, and the same delivery rate after the free allowance. | Encoded input minutes, retained library minutes by month, audience delivery minutes, resolution/quality, and optional features. Live delivery is driven by average concurrent viewers, not total registrants. |

## Illustrative Mux-only live example

Assumptions: 10 live events/month, 2 hours each, 50 average concurrent viewers, 1080p Plus live, and all recordings retained for the first month. That is 1,200 input minutes and 60,000 delivered minutes. The simple listed-rate subtotal is about **$41.10** ($37.50 input + $3.60 first-month storage + delivery below the 100,000-minute allowance), before the published $20 usage credit; if that credit applies to the same invoice, the indicative remainder is about **$21.10**. This excludes LiveKit, taxes, add-ons, any higher quality/resolution, and later-month retained storage. It is an illustration, not a quote.

An interactive LiveKit room with 50 learners plus one mentor would also generate roughly 61,200 participant WebRTC minutes for those same 1,200 room minutes, before reconnects. That is below the published Ship included minute allowance, but egress/transfer depends on actual streams, bitrate, and session design; it must be measured in a pilot. The learner count, video publishing behavior, and media routing will materially change total cost.

## Before production activation

1. Create and budget the vendor projects; verify regional availability, current quotas, terms, and exact pricing with LiveKit and Mux.
2. Keep LiveKit API secrets and Mux API/signing secrets server-side. Issue scoped, short-lived room/playback tokens from authenticated backend endpoints; never ship provider secrets to the browser.
3. Decide whether LiveKit recordings are uploaded to Mux, and define consent, access control, retention/deletion, and recording-failure behavior before storing learner video.
4. Configure webhooks and persist actual attendance, recording readiness, playback events, and provider error states before displaying analytics. Do not infer or fabricate engagement totals.
5. Run a small pilot, measure participant-minutes, egress, stored minutes, and delivered minutes, then set provider spend alerts and a hard enrollment/session policy.

## Official sources

- LiveKit Cloud pricing: https://livekit.io/pricing (participant WebRTC minutes, downstream transfer, plan prices, and media services).
- Mux Video pricing: https://www.mux.com/pricing/video (current included allowance, monthly credit, input/storage/delivery meters, and quality assumptions).
